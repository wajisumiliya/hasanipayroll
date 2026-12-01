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

    return Scaffold(
      appBar: AppBar(
        title: const Text('Super Admin'),
        actions: [
          IconButton(
            tooltip: 'Sign out',
            icon: const Icon(Icons.logout),
            onPressed: () async {
              await service.logout();
              if (!context.mounted) return;
              Navigator.of(context).pushAndRemoveUntil(
                MaterialPageRoute<void>(builder: (_) => const LoginScreen()),
                (_) => false,
              );
            },
          ),
        ],
      ),
      body: Center(
        child: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 720),
          child: ListView(
            padding: const EdgeInsets.all(24),
            children: [
              Text('Hasani Payroll', style: Theme.of(context).textTheme.headlineSmall),
              const SizedBox(height: 8),
              Text('Signed in as ${user.displayName ?? user.username}'),
              const SizedBox(height: 24),
              Card(
                child: ListTile(
                  leading: const Icon(Icons.payments_outlined),
                  title: const Text('Payroll operations'),
                  subtitle: const Text('Open the payroll, attendance, and employee tools.'),
                  trailing: const Icon(Icons.chevron_right),
                  onTap: () => Navigator.of(context).push(
                    MaterialPageRoute<void>(builder: (_) => const AdminDashboard()),
                  ),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
