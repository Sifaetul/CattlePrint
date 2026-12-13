import 'package:flutter/material.dart';

import '../services/api_service.dart';
import '../theme.dart';

class RegistryScreen extends StatefulWidget {
  const RegistryScreen({
    super.key,
    required this.settingsVersion,
    required this.onOpenSettings,
  });

  final int settingsVersion;
  final VoidCallback onOpenSettings;

  @override
  State<RegistryScreen> createState() => _RegistryScreenState();
}

class _RegistryScreenState extends State<RegistryScreen> {
  List<dynamic> _cattle = [];
  bool _loading = true;
  String? _error;

  @override
  void initState() {
    super.initState();
    _fetch();
  }

  @override
  void didUpdateWidget(covariant RegistryScreen oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.settingsVersion != widget.settingsVersion) _fetch();
  }

  Future<void> _fetch() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final records = await ApiService.getCattleRegistry();
      if (mounted) setState(() => _cattle = records);
    } catch (error) {
      if (mounted) setState(() => _error = error.toString());
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    if (_loading && _cattle.isEmpty) {
      return const Center(child: CircularProgressIndicator());
    }
    if (_error != null && _cattle.isEmpty) {
      return _EmptyRegistry(
        icon: _error!.contains('Settings')
            ? Icons.link_off_rounded
            : Icons.cloud_off_outlined,
        title: _error!.contains('Settings')
            ? 'Connect your server'
            : 'Registry unavailable',
        body: _error!,
        buttonLabel: _error!.contains('Settings')
            ? 'Open settings'
            : 'Try again',
        onPressed: _error!.contains('Settings')
            ? widget.onOpenSettings
            : _fetch,
      );
    }
    if (_cattle.isEmpty) {
      return _EmptyRegistry(
        icon: Icons.pets_outlined,
        title: 'No cattle enrolled',
        body:
            'Enrolled animals will appear here with their tag and record status.',
        buttonLabel: 'Refresh list',
        onPressed: _fetch,
      );
    }

    return RefreshIndicator(
      onRefresh: _fetch,
      child: ListView.separated(
        physics: const AlwaysScrollableScrollPhysics(),
        padding: const EdgeInsets.fromLTRB(18, 8, 18, 28),
        itemCount: _cattle.length + 1,
        separatorBuilder: (_, _) => const SizedBox(height: 10),
        itemBuilder: (context, index) {
          if (index == 0) {
            return Padding(
              padding: const EdgeInsets.only(bottom: 5),
              child: Row(
                children: [
                  Expanded(
                    child: Text(
                      '${_cattle.length} ${_cattle.length == 1 ? 'animal' : 'animals'}',
                      style: const TextStyle(color: AppColors.muted),
                    ),
                  ),
                  IconButton(
                    onPressed: _fetch,
                    tooltip: 'Refresh registry',
                    icon: const Icon(Icons.refresh_rounded),
                  ),
                ],
              ),
            );
          }
          final record = _cattle[index - 1] as Map;
          final biometrics = record['biometrics'] is List
              ? record['biometrics'] as List
              : const [];
          return Card(
            child: Padding(
              padding: const EdgeInsets.all(16),
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Container(
                    width: 44,
                    height: 44,
                    decoration: BoxDecoration(
                      color: AppColors.paleGreen,
                      borderRadius: BorderRadius.circular(14),
                    ),
                    child: const Icon(
                      Icons.pets_outlined,
                      color: AppColors.ink,
                    ),
                  ),
                  const SizedBox(width: 13),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          record['tag_number']?.toString() ?? 'No tag',
                          style: const TextStyle(
                            color: AppColors.ink,
                            fontWeight: FontWeight.w700,
                            fontSize: 16,
                          ),
                        ),
                        const SizedBox(height: 5),
                        Text(
                          record['breed']?.toString() ?? 'Breed not listed',
                          style: const TextStyle(color: AppColors.muted),
                        ),
                        const SizedBox(height: 8),
                        Wrap(
                          spacing: 12,
                          runSpacing: 5,
                          children: [
                            _Meta(
                              text: _humanize(
                                record['gender']?.toString() ?? '',
                              ),
                            ),
                            _Meta(
                              text:
                                  '${biometrics.length} ${biometrics.length == 1 ? 'photo' : 'photos'}',
                            ),
                          ],
                        ),
                      ],
                    ),
                  ),
                  _StatusPill(text: record['status']?.toString() ?? 'ACTIVE'),
                ],
              ),
            ),
          );
        },
      ),
    );
  }

  String _humanize(String value) => value.isEmpty
      ? 'Gender not listed'
      : value[0] + value.substring(1).toLowerCase();
}

class _Meta extends StatelessWidget {
  const _Meta({required this.text});
  final String text;

  @override
  Widget build(BuildContext context) =>
      Text(text, style: const TextStyle(color: AppColors.muted, fontSize: 12));
}

class _StatusPill extends StatelessWidget {
  const _StatusPill({required this.text});
  final String text;

  @override
  Widget build(BuildContext context) => Container(
    padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 6),
    decoration: BoxDecoration(
      color: AppColors.paleGreen,
      borderRadius: BorderRadius.circular(30),
    ),
    child: Text(
      _humanize(text),
      style: const TextStyle(
        color: AppColors.ink,
        fontWeight: FontWeight.w600,
        fontSize: 11,
      ),
    ),
  );

  String _humanize(String value) =>
      value.isEmpty ? 'Active' : value[0] + value.substring(1).toLowerCase();
}

class _EmptyRegistry extends StatelessWidget {
  const _EmptyRegistry({
    required this.icon,
    required this.title,
    required this.body,
    required this.buttonLabel,
    required this.onPressed,
  });
  final IconData icon;
  final String title;
  final String body;
  final String buttonLabel;
  final VoidCallback onPressed;

  @override
  Widget build(BuildContext context) => Center(
    child: Padding(
      padding: const EdgeInsets.all(26),
      child: Card(
        child: Padding(
          padding: const EdgeInsets.all(26),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Icon(icon, size: 40, color: AppColors.green),
              const SizedBox(height: 12),
              Text(
                title,
                style: Theme.of(context).textTheme.titleLarge?.copyWith(
                  color: AppColors.ink,
                  fontWeight: FontWeight.w700,
                ),
              ),
              const SizedBox(height: 7),
              Text(
                body,
                textAlign: TextAlign.center,
                style: const TextStyle(color: AppColors.muted, height: 1.4),
              ),
              const SizedBox(height: 16),
              OutlinedButton(onPressed: onPressed, child: Text(buttonLabel)),
            ],
          ),
        ),
      ),
    ),
  );
}
