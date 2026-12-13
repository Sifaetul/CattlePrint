import 'package:camera/camera.dart';
import 'package:flutter/material.dart';

import 'screens/register_screen.dart';
import 'screens/registry_screen.dart';
import 'screens/scanner_screen.dart';
import 'screens/settings_screen.dart';
import 'theme.dart';
import 'widgets/brand_mark.dart';

List<CameraDescription> cameras = [];

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  try {
    cameras = await availableCameras();
  } on CameraException catch (error) {
    debugPrint('Camera discovery failed: ${error.code}');
  }
  runApp(const CattlePrintApp());
}

class CattlePrintApp extends StatelessWidget {
  const CattlePrintApp({super.key});

  @override
  Widget build(BuildContext context) => MaterialApp(
    title: 'CattlePrint',
    debugShowCheckedModeBanner: false,
    theme: buildAppTheme(),
    home: const MainNavigationScreen(),
  );
}

class MainNavigationScreen extends StatefulWidget {
  const MainNavigationScreen({super.key});

  @override
  State<MainNavigationScreen> createState() => _MainNavigationScreenState();
}

class _MainNavigationScreenState extends State<MainNavigationScreen> {
  int _selectedIndex = 0;
  int _settingsVersion = 0;

  static const _titles = ['Scan cattle', 'Enroll cattle', 'Herd registry'];

  Future<void> _openSettings() async {
    final saved = await Navigator.of(
      context,
    ).push<bool>(MaterialPageRoute(builder: (_) => const SettingsScreen()));
    if (saved == true && mounted) setState(() => _settingsVersion++);
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(
      title: Row(
        children: [
          const BrandMark(size: 36),
          const SizedBox(width: 9),
          Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            mainAxisSize: MainAxisSize.min,
            children: [
              const Text(
                'CattlePrint',
                style: TextStyle(
                  fontSize: 17,
                  fontWeight: FontWeight.w800,
                  height: 1.1,
                ),
              ),
              Text(
                _titles[_selectedIndex],
                style: const TextStyle(
                  fontSize: 12,
                  color: AppColors.muted,
                  fontWeight: FontWeight.w500,
                ),
              ),
            ],
          ),
        ],
      ),
      actions: [
        IconButton(
          onPressed: _openSettings,
          tooltip: 'Connection settings',
          icon: const Icon(Icons.settings_outlined),
        ),
        const SizedBox(width: 6),
      ],
    ),
    body: IndexedStack(
      index: _selectedIndex,
      children: [
        ScannerScreen(
          key: const ValueKey('scanner'),
          cameras: cameras,
          settingsVersion: _settingsVersion,
          onOpenSettings: _openSettings,
        ),
        RegisterScreen(
          key: const ValueKey('register'),
          settingsVersion: _settingsVersion,
          onOpenSettings: _openSettings,
        ),
        RegistryScreen(
          key: const ValueKey('registry'),
          settingsVersion: _settingsVersion,
          onOpenSettings: _openSettings,
        ),
      ],
    ),
    bottomNavigationBar: NavigationBar(
      selectedIndex: _selectedIndex,
      onDestinationSelected: (index) => setState(() => _selectedIndex = index),
      destinations: const [
        NavigationDestination(
          icon: Icon(Icons.center_focus_weak_rounded),
          label: 'Scan',
        ),
        NavigationDestination(
          icon: Icon(Icons.add_circle_outline_rounded),
          label: 'Enroll',
        ),
        NavigationDestination(
          icon: Icon(Icons.format_list_bulleted_rounded),
          label: 'Herd',
        ),
      ],
    ),
  );
}
