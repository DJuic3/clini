import 'ward_activity.dart';
import 'ward_member.dart';

class WardOverview {
  WardOverview({
    required this.id,
    required this.name,
    required this.code,
    required this.description,
    required this.facilityName,
    required this.caregivers,
    required this.staff,
    required this.mothers,
    required this.activities,
  });

  final int id;
  final String name;
  final String? code;
  final String? description;
  final String? facilityName;
  final List<WardMember> caregivers;
  final List<WardMember> staff;
  final List<WardMember> mothers;
  final List<WardActivity> activities;

  factory WardOverview.fromJson(Map<String, dynamic> json) {
    final ward = json['ward'] as Map<String, dynamic>? ?? const {};
    return WardOverview(
      id: (ward['id'] as num?)?.toInt() ?? 0,
      name: ward['name'] as String? ?? 'Ward',
      code: ward['code'] as String?,
      description: ward['description'] as String?,
      facilityName: ward['facilityName'] as String?,
      caregivers: (json['caregivers'] as List<dynamic>? ?? const [])
          .map((row) => WardMember.fromJson(row as Map<String, dynamic>))
          .toList(),
      staff: (json['staff'] as List<dynamic>? ?? const [])
          .map((row) => WardMember.fromJson(row as Map<String, dynamic>))
          .toList(),
      mothers: (json['mothers'] as List<dynamic>? ?? const [])
          .map((row) => WardMember.fromJson(row as Map<String, dynamic>))
          .toList(),
      activities: (json['activities'] as List<dynamic>? ?? const [])
          .map((row) => WardActivity.fromJson(row as Map<String, dynamic>))
          .toList(),
    );
  }
}
