import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../models/models.dart';
import '../services/api_client.dart';
import '../services/offline_controller.dart';
import '../theme/app_theme.dart';

String? _isoDate(String? raw) {
  if (raw == null || raw.isEmpty) return null;
  return raw.split('T').first;
}

String? _trimmedOrNull(String value) {
  final trimmed = value.trim();
  return trimmed.isEmpty ? null : trimmed;
}

InputDecoration _fieldDecoration(String label, {IconData? icon, String? hint}) {
  return InputDecoration(
    labelText: label,
    hintText: hint,
    prefixIcon: icon == null ? null : Icon(icon),
    filled: true,
    fillColor: Colors.white,
    border: OutlineInputBorder(borderRadius: BorderRadius.circular(12)),
  );
}

class _FormScaffold extends StatelessWidget {
  const _FormScaffold({
    required this.title,
    required this.formKey,
    required this.saving,
    required this.error,
    required this.onSave,
    required this.children,
  });

  final String title;
  final GlobalKey<FormState> formKey;
  final bool saving;
  final String? error;
  final VoidCallback onSave;
  final List<Widget> children;

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: Text(title)),
      body: Form(
        key: formKey,
        child: ListView(
          padding: const EdgeInsets.fromLTRB(20, 16, 20, 32),
          children: [
            ...children,
            if (error != null) ...[
              const SizedBox(height: 12),
              Text(error!, style: const TextStyle(color: AppColors.danger)),
            ],
            const SizedBox(height: 20),
            FilledButton.icon(
              onPressed: saving ? null : onSave,
              icon: saving
                  ? const SizedBox(
                      width: 18,
                      height: 18,
                      child: CircularProgressIndicator(strokeWidth: 2),
                    )
                  : const Icon(Icons.check_rounded),
              label: Text(saving ? 'Saving…' : 'Save'),
            ),
          ],
        ),
      ),
    );
  }
}

class _DateField extends StatelessWidget {
  const _DateField({
    required this.label,
    required this.value,
    required this.onChanged,
    this.firstDate,
  });

  final String label;
  final DateTime? value;
  final ValueChanged<DateTime> onChanged;
  final DateTime? firstDate;

  @override
  Widget build(BuildContext context) {
    final text = value == null
        ? 'Select date'
        : value!.toIso8601String().split('T').first;
    return InkWell(
      borderRadius: BorderRadius.circular(12),
      onTap: () async {
        final now = DateTime.now();
        final picked = await showDatePicker(
          context: context,
          initialDate: value ?? now,
          firstDate: firstDate ?? DateTime(now.year - 18),
          lastDate: now,
        );
        if (picked != null) onChanged(picked);
      },
      child: InputDecorator(
        decoration: _fieldDecoration(label, icon: Icons.event_outlined),
        child: Text(text),
      ),
    );
  }
}

/// Edit a child's name, date of birth, sex, address and notes.
class EditChildDetailsScreen extends StatefulWidget {
  const EditChildDetailsScreen({super.key, required this.child});

  final ChildDetail child;

  @override
  State<EditChildDetailsScreen> createState() => _EditChildDetailsScreenState();
}

class _EditChildDetailsScreenState extends State<EditChildDetailsScreen> {
  final _formKey = GlobalKey<FormState>();
  late final TextEditingController _name;
  late final TextEditingController _address;
  late final TextEditingController _notes;
  DateTime? _dob;
  String? _sex;
  bool _saving = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    final child = widget.child;
    _name = TextEditingController(text: child.fullName);
    _address = TextEditingController(text: child.currentAddress ?? '');
    _notes = TextEditingController(text: child.notes ?? '');
    _dob = DateTime.tryParse(_isoDate(child.dateOfBirth) ?? '');
    _sex = child.sex;
  }

  @override
  void dispose() {
    _name.dispose();
    _address.dispose();
    _notes.dispose();
    super.dispose();
  }

  Future<void> _save() async {
    if (!_formKey.currentState!.validate()) return;
    final child = widget.child;
    final changes = <String, dynamic>{};
    final name = _name.text.trim();
    if (name != child.fullName) changes['full_name'] = name;
    final dob = _dob?.toIso8601String().split('T').first;
    if (dob != null && dob != _isoDate(child.dateOfBirth)) {
      changes['date_of_birth'] = dob;
    }
    if (_sex != null && _sex != child.sex) changes['sex'] = _sex;
    final address = _trimmedOrNull(_address.text);
    if (address != child.currentAddress) changes['current_address'] = address;
    final notes = _trimmedOrNull(_notes.text);
    if (notes != child.notes) changes['notes'] = notes;

    if (changes.isEmpty) {
      Navigator.of(context).pop(false);
      return;
    }

    setState(() {
      _saving = true;
      _error = null;
    });
    try {
      await context.read<ApiClient>().updateMyChild(child.id, changes);
      if (!mounted) return;
      Navigator.of(context).pop(true);
    } on OfflineQueuedException catch (err) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text('$err')));
      Navigator.of(context).pop(true);
    } catch (err) {
      if (!mounted) return;
      setState(() {
        _saving = false;
        _error = err.toString();
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    return _FormScaffold(
      title: 'Edit child details',
      formKey: _formKey,
      saving: _saving,
      error: _error,
      onSave: _save,
      children: [
        TextFormField(
          controller: _name,
          textCapitalization: TextCapitalization.words,
          decoration: _fieldDecoration('Full name', icon: Icons.badge_outlined),
          validator: (value) => (value ?? '').trim().length < 2
              ? 'Enter the child\'s full name'
              : null,
        ),
        const SizedBox(height: 12),
        _DateField(
          label: 'Date of birth',
          value: _dob,
          onChanged: (value) => setState(() => _dob = value),
        ),
        const SizedBox(height: 12),
        SegmentedButton<String>(
          segments: const [
            ButtonSegment(value: 'female', label: Text('Female')),
            ButtonSegment(value: 'male', label: Text('Male')),
          ],
          selected: {?_sex},
          emptySelectionAllowed: true,
          onSelectionChanged: (value) =>
              setState(() => _sex = value.isEmpty ? _sex : value.first),
        ),
        const SizedBox(height: 12),
        TextFormField(
          controller: _address,
          textCapitalization: TextCapitalization.sentences,
          decoration: _fieldDecoration('Address', icon: Icons.home_outlined),
        ),
        const SizedBox(height: 12),
        TextFormField(
          controller: _notes,
          minLines: 3,
          maxLines: 6,
          textCapitalization: TextCapitalization.sentences,
          decoration: _fieldDecoration('Notes', icon: Icons.notes_rounded),
        ),
      ],
    );
  }
}

const _relationships = <String, String>{
  'mother': 'Mother',
  'father': 'Father',
  'grandparent': 'Grandparent',
  'aunt_uncle': 'Aunt / uncle',
  'guardian': 'Guardian',
  'caregiver': 'Caregiver',
  'other': 'Other',
};

/// Add a guardian, or edit one when [guardian] is given.
class EditGuardianScreen extends StatefulWidget {
  const EditGuardianScreen({super.key, required this.childId, this.guardian});

  final int childId;
  final Map<String, dynamic>? guardian;

  @override
  State<EditGuardianScreen> createState() => _EditGuardianScreenState();
}

class _EditGuardianScreenState extends State<EditGuardianScreen> {
  final _formKey = GlobalKey<FormState>();
  late final TextEditingController _name;
  late final TextEditingController _phone;
  late String _relationship;
  late bool _primary;
  bool _saving = false;
  String? _error;

  bool get _isEdit => widget.guardian != null;

  @override
  void initState() {
    super.initState();
    final g = widget.guardian;
    _name = TextEditingController(text: g?['fullName']?.toString() ?? '');
    _phone = TextEditingController(text: g?['phone']?.toString() ?? '');
    final relationship = g?['relationship']?.toString();
    _relationship = _relationships.containsKey(relationship)
        ? relationship!
        : 'guardian';
    _primary = g?['isPrimary'] == true;
  }

  @override
  void dispose() {
    _name.dispose();
    _phone.dispose();
    super.dispose();
  }

  Future<void> _save() async {
    if (!_formKey.currentState!.validate()) return;
    final body = <String, dynamic>{
      'full_name': _name.text.trim(),
      'relationship': _relationship,
      'phone': _trimmedOrNull(_phone.text),
      'is_primary': _primary,
    };

    setState(() {
      _saving = true;
      _error = null;
    });
    try {
      final api = context.read<ApiClient>();
      final guardianId = (widget.guardian?['id'] as num?)?.toInt();
      if (_isEdit && guardianId != null) {
        await api.updateChildGuardian(widget.childId, guardianId, body);
      } else {
        await api.addChildGuardian(widget.childId, body);
      }
      if (!mounted) return;
      Navigator.of(context).pop(true);
    } on OfflineQueuedException catch (err) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text('$err')));
      Navigator.of(context).pop(true);
    } catch (err) {
      if (!mounted) return;
      setState(() {
        _saving = false;
        _error = err.toString();
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    return _FormScaffold(
      title: _isEdit ? 'Edit guardian' : 'Add guardian',
      formKey: _formKey,
      saving: _saving,
      error: _error,
      onSave: _save,
      children: [
        TextFormField(
          controller: _name,
          textCapitalization: TextCapitalization.words,
          decoration: _fieldDecoration('Full name', icon: Icons.person_outline),
          validator: (value) => (value ?? '').trim().length < 2
              ? 'Enter the guardian\'s name'
              : null,
        ),
        const SizedBox(height: 12),
        DropdownButtonFormField<String>(
          initialValue: _relationship,
          decoration: _fieldDecoration(
            'Relationship to child',
            icon: Icons.family_restroom_rounded,
          ),
          items: [
            for (final entry in _relationships.entries)
              DropdownMenuItem(value: entry.key, child: Text(entry.value)),
          ],
          onChanged: (value) =>
              setState(() => _relationship = value ?? 'guardian'),
        ),
        const SizedBox(height: 12),
        TextFormField(
          controller: _phone,
          keyboardType: TextInputType.phone,
          decoration: _fieldDecoration(
            'Phone',
            icon: Icons.phone_outlined,
            hint: '+263…',
          ),
        ),
        const SizedBox(height: 4),
        SwitchListTile(
          contentPadding: EdgeInsets.zero,
          title: const Text('Primary guardian'),
          value: _primary,
          onChanged: (value) => setState(() => _primary = value),
        ),
      ],
    );
  }
}

/// Record a new weight/height measurement.
class AddGrowthScreen extends StatefulWidget {
  const AddGrowthScreen({super.key, required this.childId});

  final int childId;

  @override
  State<AddGrowthScreen> createState() => _AddGrowthScreenState();
}

class _AddGrowthScreenState extends State<AddGrowthScreen> {
  final _formKey = GlobalKey<FormState>();
  final _weight = TextEditingController();
  final _height = TextEditingController();
  final _muac = TextEditingController();
  DateTime _measuredAt = DateTime.now();
  bool _saving = false;
  String? _error;

  @override
  void dispose() {
    _weight.dispose();
    _height.dispose();
    _muac.dispose();
    super.dispose();
  }

  String? _numberValidator(String? value, {required double max}) {
    final text = (value ?? '').trim();
    if (text.isEmpty) return null;
    final number = double.tryParse(text);
    if (number == null || number <= 0 || number > max) {
      return 'Enter a valid number';
    }
    return null;
  }

  Future<void> _save() async {
    if (!_formKey.currentState!.validate()) return;
    final weight = double.tryParse(_weight.text.trim());
    final height = double.tryParse(_height.text.trim());
    final muac = double.tryParse(_muac.text.trim());
    if (weight == null && height == null && muac == null) {
      setState(() => _error = 'Enter at least one measurement');
      return;
    }

    setState(() {
      _saving = true;
      _error = null;
    });
    try {
      await context.read<ApiClient>().addChildRecord(widget.childId, 'growth', {
        'measured_at': _measuredAt.toIso8601String().split('T').first,
        'weight_kg': ?weight,
        'length_height_cm': ?height,
        'muac_cm': ?muac,
      });
      if (!mounted) return;
      Navigator.of(context).pop(true);
    } on OfflineQueuedException catch (err) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text('$err')));
      Navigator.of(context).pop(true);
    } catch (err) {
      if (!mounted) return;
      setState(() {
        _saving = false;
        _error = err.toString();
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    const numberKeyboard = TextInputType.numberWithOptions(decimal: true);
    return _FormScaffold(
      title: 'Add growth measurement',
      formKey: _formKey,
      saving: _saving,
      error: _error,
      onSave: _save,
      children: [
        _DateField(
          label: 'Measured on',
          value: _measuredAt,
          firstDate: DateTime(DateTime.now().year - 6),
          onChanged: (value) => setState(() => _measuredAt = value),
        ),
        const SizedBox(height: 12),
        TextFormField(
          controller: _weight,
          keyboardType: numberKeyboard,
          decoration: _fieldDecoration(
            'Weight (kg)',
            icon: Icons.monitor_weight_outlined,
          ),
          validator: (value) => _numberValidator(value, max: 60),
        ),
        const SizedBox(height: 12),
        TextFormField(
          controller: _height,
          keyboardType: numberKeyboard,
          decoration: _fieldDecoration(
            'Height / length (cm)',
            icon: Icons.height_rounded,
          ),
          validator: (value) => _numberValidator(value, max: 150),
        ),
        const SizedBox(height: 12),
        TextFormField(
          controller: _muac,
          keyboardType: numberKeyboard,
          decoration: _fieldDecoration(
            'Mid-upper arm (MUAC, cm)',
            icon: Icons.straighten_rounded,
          ),
          validator: (value) => _numberValidator(value, max: 30),
        ),
      ],
    );
  }
}
