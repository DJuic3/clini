import 'dart:io';

import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:image_picker/image_picker.dart';
import 'package:provider/provider.dart';

import '../../services/api_client.dart';
import '../../theme/app_theme.dart';
import '../shell_screen.dart';
import 'mother_care_tips_screen.dart';

const _accent = Color(0xFF0F766E);

const _categories = <String>[
  'nutrition',
  'hygiene',
  'growth',
  'immunization',
  'breastfeeding',
  'safety',
  'fitness',
  'other',
];

/// Caregiver form to publish a Health and Child Care tip for mothers.
class CreateCareTipScreen extends StatefulWidget {
  const CreateCareTipScreen({super.key});

  @override
  State<CreateCareTipScreen> createState() => _CreateCareTipScreenState();
}

class _CreateCareTipScreenState extends State<CreateCareTipScreen> {
  final _titleCtrl = TextEditingController();
  final _summaryCtrl = TextEditingController();
  final _bodyCtrl = TextEditingController();
  final _formKey = GlobalKey<FormState>();

  String _category = 'nutrition';
  bool _notifyMothers = true;
  bool _saving = false;
  String? _error;
  XFile? _image;

  @override
  void dispose() {
    _titleCtrl.dispose();
    _summaryCtrl.dispose();
    _bodyCtrl.dispose();
    super.dispose();
  }

  Future<void> _pickImage() async {
    final picker = ImagePicker();
    final file = await picker.pickImage(
      source: ImageSource.gallery,
      maxWidth: 1600,
      imageQuality: 85,
    );
    if (!mounted || file == null) return;
    setState(() => _image = file);
  }

  Future<void> _save() async {
    if (!_formKey.currentState!.validate()) return;
    setState(() {
      _saving = true;
      _error = null;
    });

    try {
      final api = context.read<ApiClient>();
      final tipId = await api.createCareTip(
        title: _titleCtrl.text.trim(),
        summary: _summaryCtrl.text.trim().isEmpty
            ? null
            : _summaryCtrl.text.trim(),
        body: _bodyCtrl.text.trim(),
        category: _category,
        audience: 'mother',
        notifyAudience: _notifyMothers,
      );
      if (_image != null) {
        await api.uploadCareTipImage(tipId, _image!.path);
      }
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(
            _notifyMothers
                ? 'Tip published for mothers.'
                : 'Tip saved for mothers.',
          ),
        ),
      );
      context.pop(true);
    } catch (err) {
      if (!mounted) return;
      setState(() {
        _saving = false;
        _error = err.toString().replaceFirst('Exception: ', '');
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: AppColors.canvas,
      appBar: brandAppBar(context, 'New tip for mothers'),
      body: Form(
        key: _formKey,
        child: ListView(
          padding: const EdgeInsets.fromLTRB(16, 12, 16, 32),
          children: [
            Container(
              padding: const EdgeInsets.all(12),
              decoration: BoxDecoration(
                color: const Color(0xFFECFDF5),
                borderRadius: BorderRadius.circular(12),
                border: Border.all(color: const Color(0xFFA7F3D0)),
              ),
              child: const Text(
                'This tip will appear for mothers in Health and Child Care. Keep language clear and practical.',
                style: TextStyle(
                  color: Color(0xFF065F46),
                  fontSize: 12,
                  height: 1.35,
                  fontWeight: FontWeight.w600,
                ),
              ),
            ),
            const SizedBox(height: 14),
            TextFormField(
              controller: _titleCtrl,
              textCapitalization: TextCapitalization.sentences,
              style: const TextStyle(fontSize: 14),
              decoration: const InputDecoration(
                labelText: 'Title',
                hintText: 'e.g. Keep hands clean before feeding',
              ),
              validator: (value) {
                final text = (value ?? '').trim();
                if (text.length < 2) return 'Enter a short title';
                if (text.length > 160) return 'Title is too long';
                return null;
              },
            ),
            const SizedBox(height: 12),
            TextFormField(
              controller: _summaryCtrl,
              textCapitalization: TextCapitalization.sentences,
              maxLines: 2,
              style: const TextStyle(fontSize: 14),
              decoration: const InputDecoration(
                labelText: 'Short summary (optional)',
                hintText: 'One line mothers see on the tip card',
              ),
            ),
            const SizedBox(height: 12),
            DropdownButtonFormField<String>(
              initialValue: _category,
              decoration: const InputDecoration(labelText: 'Category'),
              items: [
                for (final category in _categories)
                  DropdownMenuItem(
                    value: category,
                    child: Text(
                      careTipCategoryLabel(category),
                      style: const TextStyle(fontSize: 14),
                    ),
                  ),
              ],
              onChanged: _saving
                  ? null
                  : (value) {
                      if (value == null) return;
                      setState(() => _category = value);
                    },
            ),
            const SizedBox(height: 12),
            TextFormField(
              controller: _bodyCtrl,
              textCapitalization: TextCapitalization.sentences,
              minLines: 8,
              maxLines: 16,
              style: const TextStyle(fontSize: 14, height: 1.4),
              decoration: const InputDecoration(
                labelText: 'Full tip',
                alignLabelWithHint: true,
                hintText: 'Write the guidance mothers should follow…',
              ),
              validator: (value) {
                final text = (value ?? '').trim();
                if (text.length < 10) {
                  return 'Write at least a short paragraph of guidance';
                }
                return null;
              },
            ),
            const SizedBox(height: 14),
            Text(
              'Photo (optional)',
              style: AppText.label.copyWith(fontSize: 12),
            ),
            const SizedBox(height: 8),
            Material(
              color: Colors.white,
              borderRadius: BorderRadius.circular(12),
              child: InkWell(
                borderRadius: BorderRadius.circular(12),
                onTap: _saving ? null : _pickImage,
                child: Container(
                  height: 140,
                  width: double.infinity,
                  decoration: BoxDecoration(
                    borderRadius: BorderRadius.circular(12),
                    border: Border.all(color: AppColors.border),
                  ),
                  clipBehavior: Clip.antiAlias,
                  child: _image == null
                      ? const Column(
                          mainAxisAlignment: MainAxisAlignment.center,
                          children: [
                            Icon(Icons.add_photo_alternate_outlined,
                                color: AppColors.muted),
                            SizedBox(height: 6),
                            Text(
                              'Add a photo',
                              style: TextStyle(
                                color: AppColors.muted,
                                fontSize: 12.5,
                                fontWeight: FontWeight.w600,
                              ),
                            ),
                          ],
                        )
                      : Stack(
                          fit: StackFit.expand,
                          children: [
                            Image.file(File(_image!.path), fit: BoxFit.cover),
                            Positioned(
                              right: 8,
                              top: 8,
                              child: Material(
                                color: Colors.black54,
                                borderRadius: BorderRadius.circular(20),
                                child: IconButton(
                                  visualDensity: VisualDensity.compact,
                                  onPressed: _saving
                                      ? null
                                      : () => setState(() => _image = null),
                                  icon: const Icon(
                                    Icons.close,
                                    color: Colors.white,
                                    size: 18,
                                  ),
                                ),
                              ),
                            ),
                          ],
                        ),
                ),
              ),
            ),
            const SizedBox(height: 8),
            SwitchListTile.adaptive(
              contentPadding: EdgeInsets.zero,
              title: const Text(
                'Notify mothers',
                style: TextStyle(fontSize: 13.5, fontWeight: FontWeight.w700),
              ),
              subtitle: const Text(
                'Send an alert when this tip is published',
                style: TextStyle(fontSize: 12, color: AppColors.muted),
              ),
              value: _notifyMothers,
              activeThumbColor: _accent,
              onChanged: _saving
                  ? null
                  : (value) => setState(() => _notifyMothers = value),
            ),
            if (_error != null) ...[
              const SizedBox(height: 8),
              Text(
                _error!,
                style: const TextStyle(color: AppColors.danger, fontSize: 12.5),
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
                  : const Text('Publish tip'),
            ),
          ],
        ),
      ),
    );
  }
}
