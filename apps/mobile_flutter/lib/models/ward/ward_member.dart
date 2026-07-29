class WardMember {
  WardMember({
    required this.id,
    required this.fullName,
    required this.phone,
    required this.email,
    required this.roleLabel,
  });

  final int id;
  final String fullName;
  final String? phone;
  final String? email;
  final String roleLabel;

  factory WardMember.fromJson(Map<String, dynamic> json) {
    return WardMember(
      id: (json['id'] as num).toInt(),
      fullName: json['fullName'] as String? ?? '',
      phone: json['phone'] as String?,
      email: json['email'] as String?,
      roleLabel: json['roleLabel'] as String? ?? 'Member',
    );
  }
}
