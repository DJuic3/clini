import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';

import '../../models/models.dart';
import '../../services/api_client.dart';
import '../../theme/app_theme.dart';
import '../shell_screen.dart';

const _accent = Color(0xFF0369A1);

const _vaccineSuggestions = <String>[
  'BCG',
  'OPV',
  'Pentavalent',
  'PCV',
  'Rotavirus',
  'Measles',
  'Vitamin A',
];

/// Caregiver form to schedule a visit or vaccine for a ward child.
class CreateScheduleItemScreen extends StatefulWidget {
  const CreateScheduleItemScreen({super.key});

  @override
  State<CreateScheduleItemScreen> createState() =>
      _CreateScheduleItemScreenState();
}

class _CreateScheduleItemScreenState extends State<CreateScheduleItemScreen> {
  final _titleCtrl = TextEditingController();
  final _doseCtrl = TextEditingController();
  final _notesCtrl = TextEditingController();
  final _formKey = GlobalKey<FormState>();

  List<ChildSummary> _children = const [];
  bool _loadingChildren = true;
  String? _childrenError;
  int? _childId;
  String _kind = 'immunization';
  DateTime _dueAt = DateTime.now().add(const Duration(days: 7));
  bool _saving = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) => _loadChildren());
  }

  @override
  void dispose() {
    _titleCtrl.dispose();
    _doseCtrl.dispose();
    _notesCtrl.dispose();
    super.dispose();
  }

  Future<void> _loadChildren() async {
    setState(() {
      _loadingChildren = true;
      _childrenError = null;
    });
    try {
      final children = await context.read<ApiClient>().listMyChildren();
      if (!mounted) return;
      setState(() {
        _children = children;
        _loadingChildren = false;
        if (_childId == null && children.isNotEmpty) {
          _childId = children.first.id;
        }
      });
    } catch (err) {
      if (!mounted) return;
      setState(() {
        _loadingChildren = false;
        _childrenError = err.toString().replaceFirst('Exception: ', '');
      });
    }
  }

  String get _dueLabel {
    final dd = _dueAt.day.toString().padLeft(2, '0');
    final mo = _dueAt.month.toString().padLeft(2, '0');
    return '$dd/$mo/${_dueAt.year}';
  }

  String get _dueIso {
    final y = _dueAt.year.toString().padLeft(4, '0');
    final m = _dueAt.month.toString().padLeft(2, '0');
    final d = _dueAt.day.toString().padLeft(2, '0');
    return '$y-$m-$d';
  }

  Future<void> _pickDate() async {
    final picked = await showDatePicker(
      context: context,
      initialDate: _dueAt,
      firstDate: DateTime.now().subtract(const Duration(days: 30)),
      lastDate: DateTime.now().add(const Duration(days: 365 * 2)),
    );
    if (picked == null || !mounted) return;
    setState(() => _dueAt = picked);
  }

  Future<void> _save() async {
    if (!_formKey.currentState!.validate()) return;
    final childId = _childId;
    if (childId == null) {
      setState(() => _error = 'Select a child in your ward');
      return;
    }

    setState(() {
      _saving = true;
      _error = null;
    });

    try {
      final itemId = await context.read<ApiClient>().createMyChildScheduleItem(
            kind: _kind,
            childId: childId,
            dueAt: _dueIso,
            title: _titleCtrl.text.trim(),
            doseLabel: _kind == 'immunization' && _doseCtrl.text.trim().isNotEmpty
                ? _doseCtrl.text.trim()
                : null,
            notes: _notesCtrl.text.trim().isEmpty ? null : _notesCtrl.text.trim(),
            appointmentType: _kind == 'appointment' ? 'clinic' : null,
            visitType: _kind == 'clinic_visit' ? 'follow_up' : null,
          );
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Scheduled for this ward child.')),
      );
      if (itemId.isNotEmpty) {
        context.pop(true);
      } else {
        context.pop(true);
      }
    } catch (err) {
      if (!mounted) return;
      setState(() {
        _saving = false;
        _error = err.toString().replaceFirst('Exception: ', '');
      });
    }
  }

  String get _titleLabel {
    switch (_kind) {
      case 'immunization':
        return 'Vaccine name';
      case 'clinic_visit':
        return 'Visit purpose';
      default:
        return 'Appointment purpose';
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: AppColors.canvas,
      appBar: brandAppBar(context, 'Schedule visit / vaccine'),
      body: _loadingChildren
          ? const Center(child: CircularProgressIndicator())
          : _childrenError != null
              ? Center(
                  child: Padding(
                    padding: const EdgeInsets.all(24),
                    child: Column(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        Text(
                          _childrenError!,
                          textAlign: TextAlign.center,
                          style: const TextStyle(color: AppColors.danger),
                        ),
                        const SizedBox(height: 12),
                        OutlinedButton(
                          onPressed: _loadChildren,
                          child: const Text('Retry'),
                        ),
                      ],
                    ),
                  ),
                )
              : _children.isEmpty
                  ? const Center(
                      child: Padding(
                        padding: EdgeInsets.all(28),
                        child: Text(
                          'No children in your wards yet. You can only schedule for children in your assigned wards.',
                          textAlign: TextAlign.center,
                          style: TextStyle(color: AppColors.muted, height: 1.4),
                        ),
                      ),
                    )
                  : Form(
                      key: _formKey,
                      child: ListView(
                        padding: const EdgeInsets.fromLTRB(16, 12, 16, 32),
                        children: [
                          Container(
                            padding: const EdgeInsets.all(12),
                            decoration: BoxDecoration(
                              color: const Color(0xFFEFF6FF),
                              borderRadius: BorderRadius.circular(12),
                              border: Border.all(color: const Color(0xFF93C5FD)),
                            ),
                            child: const Text(
                              'Only children in your assigned wards or facility can be scheduled here. Mothers get reminders automatically.',
                              style: TextStyle(
                                color: Color(0xFF1E3A8A),
                                fontSize: 12,
                                height: 1.35,
                                fontWeight: FontWeight.w600,
                              ),
                            ),
                          ),
                          const SizedBox(height: 14),
                          DropdownButtonFormField<int>(
                            initialValue: _childId,
                            decoration: const InputDecoration(
                              labelText: 'Child (ward)',
                            ),
                            items: [
                              for (final child in _children)
                                DropdownMenuItem(
                                  value: child.id,
                                  child: Text(
                                    [
                                      child.fullName,
                                      if (child.wardName != null &&
                                          child.wardName!.isNotEmpty)
                                        child.wardName!,
                                    ].join(' · '),
                                    style: const TextStyle(fontSize: 14),
                                    overflow: TextOverflow.ellipsis,
                                  ),
                                ),
                            ],
                            onChanged: _saving
                                ? null
                                : (value) => setState(() => _childId = value),
                            validator: (value) =>
                                value == null ? 'Select a child' : null,
                          ),
                          const SizedBox(height: 12),
                          Text(
                            'Type',
                            style: AppText.label.copyWith(fontSize: 12),
                          ),
                          const SizedBox(height: 8),
                          Wrap(
                            spacing: 8,
                            runSpacing: 8,
                            children: [
                              _KindChip(
                                label: 'Vaccine',
                                selected: _kind == 'immunization',
                                onTap: () =>
                                    setState(() => _kind = 'immunization'),
                              ),
                              _KindChip(
                                label: 'Appointment',
                                selected: _kind == 'appointment',
                                onTap: () =>
                                    setState(() => _kind = 'appointment'),
                              ),
                              _KindChip(
                                label: 'Clinic visit',
                                selected: _kind == 'clinic_visit',
                                onTap: () =>
                                    setState(() => _kind = 'clinic_visit'),
                              ),
                            ],
                          ),
                          const SizedBox(height: 12),
                          TextFormField(
                            controller: _titleCtrl,
                            textCapitalization: TextCapitalization.sentences,
                            style: const TextStyle(fontSize: 14),
                            decoration: InputDecoration(
                              labelText: _titleLabel,
                              hintText: _kind == 'immunization'
                                  ? 'e.g. Measles'
                                  : 'e.g. Growth check',
                            ),
                            validator: (value) {
                              final text = (value ?? '').trim();
                              if (text.length < 2) return 'Enter a short title';
                              return null;
                            },
                          ),
                          if (_kind == 'immunization') ...[
                            const SizedBox(height: 8),
                            Wrap(
                              spacing: 6,
                              runSpacing: 6,
                              children: [
                                for (final vaccine in _vaccineSuggestions)
                                  ActionChip(
                                    label: Text(
                                      vaccine,
                                      style: const TextStyle(fontSize: 11.5),
                                    ),
                                    onPressed: _saving
                                        ? null
                                        : () => setState(
                                              () => _titleCtrl.text = vaccine,
                                            ),
                                  ),
                              ],
                            ),
                            const SizedBox(height: 12),
                            TextFormField(
                              controller: _doseCtrl,
                              style: const TextStyle(fontSize: 14),
                              decoration: const InputDecoration(
                                labelText: 'Dose label (optional)',
                                hintText: 'e.g. 1st dose',
                              ),
                            ),
                          ],
                          const SizedBox(height: 12),
                          Material(
                            color: Colors.white,
                            borderRadius: BorderRadius.circular(12),
                            child: InkWell(
                              borderRadius: BorderRadius.circular(12),
                              onTap: _saving ? null : _pickDate,
                              child: InputDecorator(
                                decoration: const InputDecoration(
                                  labelText: 'Due date',
                                  border: OutlineInputBorder(),
                                ),
                                child: Row(
                                  children: [
                                    const Icon(
                                      Icons.event_rounded,
                                      size: 18,
                                      color: AppColors.muted,
                                    ),
                                    const SizedBox(width: 8),
                                    Text(
                                      _dueLabel,
                                      style: const TextStyle(
                                        fontSize: 14,
                                        fontWeight: FontWeight.w600,
                                      ),
                                    ),
                                  ],
                                ),
                              ),
                            ),
                          ),
                          const SizedBox(height: 12),
                          TextFormField(
                            controller: _notesCtrl,
                            maxLines: 3,
                            style: const TextStyle(fontSize: 14),
                            decoration: const InputDecoration(
                              labelText: 'Notes (optional)',
                              alignLabelWithHint: true,
                            ),
                          ),
                          if (_error != null) ...[
                            const SizedBox(height: 10),
                            Text(
                              _error!,
                              style: const TextStyle(
                                color: AppColors.danger,
                                fontSize: 12.5,
                              ),
                            ),
                          ],
                          const SizedBox(height: 16),
                          FilledButton(
                            onPressed: _saving ? null : _save,
                            style: FilledButton.styleFrom(
                              backgroundColor: _accent,
                              minimumSize: const Size.fromHeight(48),
                            ),
                            child: _saving
                                ? const SizedBox(
                                    width: 20,
                                    height: 20,
                                    child: CircularProgressIndicator(
                                      strokeWidth: 2,
                                      color: Colors.white,
                                    ),
                                  )
                                : const Text('Save schedule'),
                          ),
                        ],
                      ),
                    ),
    );
  }
}

class _KindChip extends StatelessWidget {
  const _KindChip({
    required this.label,
    required this.selected,
    required this.onTap,
  });

  final String label;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return Material(
      color: selected ? _accent : Colors.white,
      borderRadius: BorderRadius.circular(999),
      child: InkWell(
        borderRadius: BorderRadius.circular(999),
        onTap: onTap,
        child: Container(
          padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(999),
            border: Border.all(
              color: selected ? _accent : AppColors.border,
            ),
          ),
          child: Text(
            label,
            style: TextStyle(
              color: selected ? Colors.white : AppColors.ink,
              fontWeight: FontWeight.w700,
              fontSize: 12.5,
            ),
          ),
        ),
      ),
    );
  }
}
