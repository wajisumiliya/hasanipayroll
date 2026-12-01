import 'package:flutter/material.dart';

import '../services/app_service.dart';
import 'admin_dashboard.dart';
import 'login_screen.dart';

class SuperAdminDashboard extends StatelessWidget {
  const SuperAdminDashboard({super.key});

  @override
  Widget build(BuildContext context) {
    final service = AppService.instance;
    final user = service.currentUser;
    if (user == null || !user.isSuperAdmin) return const LoginScreen();

    return const AdminDashboard(superAdmin: true);
  }
}
