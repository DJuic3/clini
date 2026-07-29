import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';

import '../../services/api_client.dart';
import '../../theme/app_theme.dart';

class AbuseReportScreen extends StatefulWidget {
  const AbuseReportScreen({super.key});

  @override
  State<AbuseReportScreen> createState() => _AbuseReportScreenState();
}

class _AbuseReportScreenState extends State<AbuseReportScreen> {
  final _details = TextEditingController();
  String _severity = 'high';
  bool _loading = false;
  bool _safeToContact = true;

  @override
  void dispose() {
    _details.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    if (_details.text.trim().length < 3) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Please share a short description')),
      );
      return;
    }

    setState(() => _loading = true);
    try {
      await context.read<ApiClient>().createIncident(
            category: 'domestic_abuse',
            title: 'Confidential domestic abuse report',
            description:
                '${_details.text.trim()}\n\nSafe to contact: ${_safeToContact ? 'yes' : 'no — use discreet channels'}',
            severity: _severity,
          );
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text(
            'Report received. Support teams have been notified discreetly.',
          ),
        ),
      );
      context.pop();
    } catch (err) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(err.toString())),
      );
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Safety report')),
      body: ListView(
        padding: const EdgeInsets.all(20),
        children: [
          Container(
            padding: const EdgeInsets.all(14),
            decoration: BoxDecoration(
              color: const Color(0xFFFEE4E2),
              borderRadius: BorderRadius.circular(14),
            ),
            child: const Text(
              'This report is confidential. Clinic staff and your linked caregiver are notified so they can support you safely.',
              style: TextStyle(height: 1.4, color: AppColors.danger),
            ),
          ),
          const SizedBox(height: 16),
          const Text(
            'What happened / what do you need?',
            style: TextStyle(fontWeight: FontWeight.w700, color: AppColors.muted),
          ),
          const SizedBox(height: 6),
          TextField(
            controller: _details,
            minLines: 5,
            maxLines: 8,
            decoration: const InputDecoration(
              hintText: 'Share only what you are comfortable sharing',
            ),
          ),
          const SizedBox(height: 14),
          const Text(
            'Urgency',
            style: TextStyle(fontWeight: FontWeight.w700, color: AppColors.muted),
          ),
          const SizedBox(height: 6),
          SegmentedButton<String>(
            segments: const [
              ButtonSegment(value: 'medium', label: Text('Soon')),
              ButtonSegment(value: 'high', label: Text('Urgent')),
              ButtonSegment(value: 'critical', label: Text('Now')),
            ],
            selected: {_severity},
            onSelectionChanged: (value) =>
                setState(() => _severity = value.first),
          ),
          const SizedBox(height: 8),
          SwitchListTile(
            contentPadding: EdgeInsets.zero,
            title: const Text('It is safe to contact me directly'),
            value: _safeToContact,
            onChanged: (value) => setState(() => _safeToContact = value),
          ),
          const SizedBox(height: 12),
          ElevatedButton(
            style: ElevatedButton.styleFrom(backgroundColor: AppColors.danger),
            onPressed: _loading ? null : _submit,
            child: _loading
                ? const SizedBox(
                    width: 22,
                    height: 22,
                    child: CircularProgressIndicator(
                      strokeWidth: 2,
                      color: Colors.white,
                    ),
                  )
                : const Text('Submit confidential report'),
          ),
        ],
      ),
    );
  }
}
