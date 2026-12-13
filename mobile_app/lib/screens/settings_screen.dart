import 'package:flutter/material.dart';

import '../services/api_service.dart';
import '../theme.dart';

class SettingsScreen extends StatefulWidget {
  const SettingsScreen({super.key});

  @override
  State<SettingsScreen> createState() => _SettingsScreenState();
}

class _SettingsScreenState extends State<SettingsScreen> {
  final _baseUrlController = TextEditingController();
  final _tokenController = TextEditingController();
  bool _loading = true;
  bool _saving = false;
  bool _testing = false;
  String? _message;
  bool _messageIsError = false;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    final baseUrl = await ApiService.readBaseUrl();
    if (!mounted) return;
    setState(() {
      _baseUrlController.text = baseUrl;
      _loading = false;
    });
  }

  Future<void> _save() async {
    setState(() {
      _saving = true;
      _message = null;
    });
    try {
      final enteredToken = _tokenController.text.trim();
      final token = enteredToken.isNotEmpty
          ? enteredToken
          : await ApiService.readAccessToken();
      await ApiService.saveSettings(
        baseUrl: _baseUrlController.text,
        accessToken: token,
      );
      if (!mounted) return;
      Navigator.of(context).pop(true);
    } on ApiException catch (error) {
      if (mounted) {
        setState(() {
          _message = error.message;
          _messageIsError = true;
        });
      }
    } catch (_) {
      if (mounted) {
        setState(() {
          _message = 'Settings could not be saved on this device.';
          _messageIsError = true;
        });
      }
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  Future<void> _checkServer() async {
    setState(() {
      _testing = true;
      _message = null;
    });
    try {
      final health = await ApiService.checkHealth(_baseUrlController.text);
      final modelReady = health['model_ready'] == true;
      final databaseReady = health['database_ready'] == true;
      final storageReady = health['storage_ready'] == true;
      final authReady = health['auth_ready'] == true;
      final ready = modelReady && databaseReady && storageReady && authReady;
      if (mounted) {
        setState(() {
          _message = ready
              ? 'Server, database and trained model are ready.'
              : 'Server reached. Readiness: database ${databaseReady ? 'ready' : 'not ready'}, model ${modelReady ? 'ready' : 'not ready'}, storage ${storageReady ? 'ready' : 'not ready'}, API access ${authReady ? 'ready' : 'not ready'}.';
          _messageIsError = !ready;
        });
      }
    } on ApiException catch (error) {
      if (mounted) {
        setState(() {
          _message = error.message;
          _messageIsError = true;
        });
      }
    } catch (_) {
      if (mounted) {
        setState(() {
          _message =
              'Could not reach the server. Check the address and network.';
          _messageIsError = true;
        });
      }
    } finally {
      if (mounted) setState(() => _testing = false);
    }
  }

  Future<void> _clearToken() async {
    await ApiService.removeAccessToken();
    if (mounted) {
      setState(() {
        _message = 'Saved token removed from this device.';
        _messageIsError = false;
      });
    }
  }

  @override
  void dispose() {
    _baseUrlController.dispose();
    _tokenController.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Connection settings')),
      body: _loading
          ? const Center(child: CircularProgressIndicator())
          : ListView(
              padding: const EdgeInsets.fromLTRB(20, 8, 20, 28),
              children: [
                const _SectionIntro(
                  title: 'Connect to your CattlePrint server',
                  subtitle:
                      'Use the server address and bearer token supplied by the person managing your API.',
                ),
                const SizedBox(height: 18),
                TextField(
                  controller: _baseUrlController,
                  autocorrect: false,
                  keyboardType: TextInputType.url,
                  textInputAction: TextInputAction.next,
                  decoration: const InputDecoration(
                    labelText: 'Server address',
                    hintText: 'https://api.example.com',
                    prefixIcon: Icon(Icons.link_rounded),
                  ),
                ),
                const SizedBox(height: 12),
                TextField(
                  controller: _tokenController,
                  autocorrect: false,
                  enableSuggestions: false,
                  obscureText: true,
                  decoration: const InputDecoration(
                    labelText: 'CattlePrint API bearer token',
                    hintText: 'Leave empty to keep the saved token',
                    prefixIcon: Icon(Icons.key_rounded),
                  ),
                ),
                const SizedBox(height: 9),
                const Text(
                  'The token is stored in Android secure storage. This is different from a PraniSheba API key.',
                  style: TextStyle(
                    color: AppColors.muted,
                    height: 1.4,
                    fontSize: 13,
                  ),
                ),
                const SizedBox(height: 18),
                if (_message != null) ...[
                  _Notice(message: _message!, isError: _messageIsError),
                  const SizedBox(height: 14),
                ],
                FilledButton.icon(
                  onPressed: _saving ? null : _save,
                  icon: _saving
                      ? const SizedBox.square(
                          dimension: 18,
                          child: CircularProgressIndicator(strokeWidth: 2),
                        )
                      : const Icon(Icons.save_outlined),
                  label: Text(_saving ? 'Saving' : 'Save connection'),
                ),
                const SizedBox(height: 10),
                OutlinedButton.icon(
                  onPressed: _testing ? null : _checkServer,
                  icon: _testing
                      ? const SizedBox.square(
                          dimension: 18,
                          child: CircularProgressIndicator(strokeWidth: 2),
                        )
                      : const Icon(Icons.wifi_tethering_rounded),
                  label: Text(
                    _testing ? 'Checking server' : 'Check server readiness',
                  ),
                ),
                TextButton.icon(
                  onPressed: _saving ? null : _clearToken,
                  icon: const Icon(Icons.delete_outline_rounded),
                  label: const Text('Remove saved token from this device'),
                ),
                const SizedBox(height: 26),
                const _SectionIntro(
                  title: 'Before field use',
                  subtitle:
                      'Identification stays unavailable until the server has a trained and validated model checkpoint. A reachable server by itself does not verify cattle.',
                ),
                const SizedBox(height: 16),
                const _Notice(
                  message:
                      'Use an HTTPS address in the release app. Plain HTTP is allowed only in debug builds for local development.',
                  isError: false,
                ),
              ],
            ),
    );
  }
}

class _SectionIntro extends StatelessWidget {
  const _SectionIntro({required this.title, required this.subtitle});

  final String title;
  final String subtitle;

  @override
  Widget build(BuildContext context) => Column(
    crossAxisAlignment: CrossAxisAlignment.start,
    children: [
      Text(
        title,
        style: Theme.of(context).textTheme.titleLarge?.copyWith(
          color: AppColors.ink,
          fontWeight: FontWeight.w700,
        ),
      ),
      const SizedBox(height: 6),
      Text(
        subtitle,
        style: const TextStyle(color: AppColors.muted, height: 1.45),
      ),
    ],
  );
}

class _Notice extends StatelessWidget {
  const _Notice({required this.message, required this.isError});

  final String message;
  final bool isError;

  @override
  Widget build(BuildContext context) => Container(
    padding: const EdgeInsets.all(14),
    decoration: BoxDecoration(
      color: isError ? const Color(0xFFF6E8E2) : AppColors.paleGreen,
      borderRadius: BorderRadius.circular(14),
    ),
    child: Text(
      message,
      style: TextStyle(
        color: isError ? AppColors.danger : AppColors.ink,
        height: 1.4,
      ),
    ),
  );
}
