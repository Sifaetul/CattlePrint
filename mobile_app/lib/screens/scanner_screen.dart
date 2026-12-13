import 'dart:async';

import 'package:camera/camera.dart';
import 'package:flutter/material.dart';
import 'package:image_picker/image_picker.dart';

import '../services/api_service.dart';
import '../theme.dart';
import '../widgets/muzzle_reticle.dart';

class ScannerScreen extends StatefulWidget {
  const ScannerScreen({
    super.key,
    required this.cameras,
    required this.settingsVersion,
    required this.onOpenSettings,
  });

  final List<CameraDescription> cameras;
  final int settingsVersion;
  final VoidCallback onOpenSettings;

  @override
  State<ScannerScreen> createState() => _ScannerScreenState();
}

class _ScannerScreenState extends State<ScannerScreen>
    with WidgetsBindingObserver {
  CameraController? _controller;
  int _cameraIndex = 0;
  bool _cameraLoading = true;
  bool _working = false;
  bool _configured = false;
  bool _paused = false;
  String? _cameraError;
  String? _requestError;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    _cameraIndex = widget.cameras.indexWhere(
      (camera) => camera.lensDirection == CameraLensDirection.back,
    );
    if (_cameraIndex < 0) _cameraIndex = 0;
    _refreshConfiguration();
  }

  @override
  void didUpdateWidget(covariant ScannerScreen oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.settingsVersion != widget.settingsVersion) {
      _refreshConfiguration();
    }
  }

  Future<void> _refreshConfiguration() async {
    final configured = await ApiService.isConfigured();
    if (!mounted) return;
    setState(() => _configured = configured);
    if (configured && _controller == null && !_paused) {
      await _initializeCamera();
    } else if (!configured && _controller != null) {
      final oldController = _controller;
      _controller = null;
      await oldController?.dispose();
    }
  }

  Future<void> _initializeCamera() async {
    if (_paused || widget.cameras.isEmpty) {
      if (mounted) {
        setState(() {
          _cameraLoading = false;
          _cameraError = widget.cameras.isEmpty
              ? 'No camera was found on this device.'
              : null;
        });
      }
      return;
    }

    final previous = _controller;
    _controller = null;
    await previous?.dispose();
    if (!mounted) return;

    setState(() {
      _cameraLoading = true;
      _cameraError = null;
    });
    final controller = CameraController(
      widget.cameras[_cameraIndex],
      ResolutionPreset.high,
      enableAudio: false,
    );
    try {
      await controller.initialize();
      if (!mounted || _paused) {
        await controller.dispose();
        return;
      }
      setState(() {
        _controller = controller;
        _cameraLoading = false;
      });
    } on CameraException catch (error) {
      await controller.dispose();
      if (!mounted) return;
      setState(() {
        _cameraLoading = false;
        _cameraError = switch (error.code) {
          'CameraAccessDenied' || 'CameraAccessDeniedWithoutPrompt' =>
            'Allow camera access in Android settings, or choose a photo instead.',
          _ => 'The camera could not start. Choose a photo or try again.',
        };
      });
    } catch (_) {
      await controller.dispose();
      if (mounted) {
        setState(() {
          _cameraLoading = false;
          _cameraError =
              'The camera could not start. Choose a photo or try again.';
        });
      }
    }
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.inactive ||
        state == AppLifecycleState.paused) {
      _paused = true;
      final current = _controller;
      _controller = null;
      unawaited(current?.dispose());
      if (mounted) setState(() => _cameraLoading = false);
    } else if (state == AppLifecycleState.resumed) {
      _paused = false;
      if (_configured) unawaited(_initializeCamera());
    }
  }

  Future<void> _switchCamera() async {
    if (widget.cameras.length < 2 || _working) return;
    _cameraIndex = (_cameraIndex + 1) % widget.cameras.length;
    await _initializeCamera();
  }

  Future<void> _capture() async {
    final controller = _controller;
    if (controller == null || !controller.value.isInitialized || _working) {
      return;
    }
    try {
      setState(() => _working = true);
      final image = await controller.takePicture();
      await _identify(image);
    } on CameraException catch (error) {
      if (mounted) {
        setState(
          () => _requestError =
              error.description ?? 'The photo could not be captured.',
        );
      }
    } catch (error) {
      if (mounted) setState(() => _requestError = error.toString());
    } finally {
      if (mounted) setState(() => _working = false);
    }
  }

  Future<void> _pickPhoto() async {
    if (_working) return;
    try {
      final image = await ImagePicker().pickImage(
        source: ImageSource.gallery,
        imageQuality: 90,
      );
      if (image == null || !mounted) return;
      setState(() => _working = true);
      await _identify(image);
    } catch (_) {
      if (mounted) {
        setState(
          () => _requestError = 'The selected photo could not be opened.',
        );
      }
    } finally {
      if (mounted) setState(() => _working = false);
    }
  }

  Future<void> _identify(XFile image) async {
    try {
      final result = await ApiService.identifyCattle(image);
      if (!mounted) return;
      setState(() => _requestError = null);
      await _showResult(result);
    } catch (error) {
      if (mounted) setState(() => _requestError = error.toString());
    }
  }

  Future<void> _showResult(Map<String, dynamic> result) async {
    final matched = result['matched'] == true;
    final status = result['status']?.toString() ?? 'UNKNOWN_ANIMAL';
    final cattle = result['cattle'] is Map ? result['cattle'] as Map : null;
    final score = (result['similarity_score'] as num?)?.toDouble();
    final title = matched
        ? 'Possible match'
        : status == 'BORDERLINE'
        ? 'Needs another photo'
        : 'No match found';
    final color = matched
        ? AppColors.green
        : status == 'BORDERLINE'
        ? AppColors.clay
        : AppColors.muted;

    await showModalBottomSheet<void>(
      context: context,
      showDragHandle: true,
      isScrollControlled: true,
      backgroundColor: AppColors.card,
      builder: (context) => SafeArea(
        child: Padding(
          padding: const EdgeInsets.fromLTRB(22, 8, 22, 28),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                title,
                style: Theme.of(context).textTheme.headlineSmall?.copyWith(
                  color: color,
                  fontWeight: FontWeight.w700,
                ),
              ),
              const SizedBox(height: 10),
              Text(
                result['message']?.toString() ??
                    'Review the result before updating any animal record.',
                style: const TextStyle(color: AppColors.muted, height: 1.45),
              ),
              if (cattle != null) ...[
                const SizedBox(height: 18),
                _ResultRow(
                  label: 'Tag',
                  value: cattle['tag_number']?.toString() ?? '—',
                ),
                _ResultRow(
                  label: 'Breed',
                  value: cattle['breed']?.toString() ?? '—',
                ),
                _ResultRow(
                  label: 'Gender',
                  value: cattle['gender']?.toString() ?? '—',
                ),
              ],
              if (score != null) ...[
                const SizedBox(height: 10),
                Text(
                  'Model similarity score  ${(score * 100).toStringAsFixed(1)}%',
                  style: const TextStyle(color: AppColors.muted, fontSize: 13),
                ),
                const SizedBox(height: 6),
                const Text(
                  'This score is not a verified probability. Check the animal tag and physical features.',
                  style: TextStyle(
                    color: AppColors.muted,
                    fontSize: 12,
                    height: 1.4,
                  ),
                ),
              ],
              const SizedBox(height: 20),
              SizedBox(
                width: double.infinity,
                child: FilledButton(
                  onPressed: () => Navigator.pop(context),
                  child: const Text('Done'),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    final controller = _controller;
    _controller = null;
    unawaited(controller?.dispose());
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    if (!_configured) return _setupCard();

    return ListView(
      padding: const EdgeInsets.fromLTRB(18, 8, 18, 28),
      children: [
        const Text(
          'Bring the camera close to a clean, dry muzzle. Keep the nose inside the guide and hold steady.',
          style: TextStyle(color: AppColors.muted, height: 1.45),
        ),
        const SizedBox(height: 16),
        Card(
          clipBehavior: Clip.antiAlias,
          child: AspectRatio(
            aspectRatio: 0.88,
            child: Stack(
              fit: StackFit.expand,
              children: [
                if (_controller != null && _controller!.value.isInitialized)
                  CameraPreview(_controller!)
                else
                  Container(
                    color: AppColors.paleGreen,
                    alignment: Alignment.center,
                    padding: const EdgeInsets.all(24),
                    child: Column(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        Icon(
                          _cameraError == null
                              ? Icons.camera_alt_outlined
                              : Icons.photo_camera_back_outlined,
                          size: 40,
                          color: AppColors.green,
                        ),
                        const SizedBox(height: 12),
                        Text(
                          _cameraError ??
                              (_cameraLoading
                                  ? 'Starting camera'
                                  : 'Camera unavailable'),
                          textAlign: TextAlign.center,
                          style: const TextStyle(
                            color: AppColors.ink,
                            fontWeight: FontWeight.w600,
                          ),
                        ),
                        if (_cameraError != null) ...[
                          const SizedBox(height: 12),
                          OutlinedButton(
                            onPressed: _initializeCamera,
                            child: const Text('Try camera again'),
                          ),
                        ],
                      ],
                    ),
                  ),
                if (_controller != null && _controller!.value.isInitialized)
                  const Center(
                    child: SizedBox(
                      width: 250,
                      height: 190,
                      child: CustomPaint(painter: MuzzleReticlePainter()),
                    ),
                  ),
                Positioned(
                  top: 14,
                  left: 14,
                  child: Container(
                    padding: const EdgeInsets.symmetric(
                      horizontal: 10,
                      vertical: 7,
                    ),
                    decoration: BoxDecoration(
                      color: AppColors.card.withValues(alpha: 0.94),
                      borderRadius: BorderRadius.circular(30),
                    ),
                    child: const Row(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        Icon(
                          Icons.wb_sunny_outlined,
                          size: 15,
                          color: AppColors.green,
                        ),
                        SizedBox(width: 6),
                        Text(
                          'Even light works best',
                          style: TextStyle(fontSize: 12, color: AppColors.ink),
                        ),
                      ],
                    ),
                  ),
                ),
                if (_working)
                  ColoredBox(
                    color: AppColors.ink.withValues(alpha: 0.45),
                    child: const Center(
                      child: CircularProgressIndicator(color: Colors.white),
                    ),
                  ),
              ],
            ),
          ),
        ),
        const SizedBox(height: 14),
        Row(
          children: [
            Expanded(
              child: FilledButton.icon(
                onPressed: _working ? null : _capture,
                icon: const Icon(Icons.camera_alt_outlined),
                label: const Text('Scan muzzle'),
              ),
            ),
            const SizedBox(width: 10),
            OutlinedButton.icon(
              onPressed: _working ? null : _pickPhoto,
              icon: const Icon(Icons.photo_library_outlined),
              label: const Text('Photo'),
            ),
            if (widget.cameras.length > 1) ...[
              const SizedBox(width: 4),
              IconButton(
                onPressed: _working ? null : _switchCamera,
                tooltip: 'Switch camera',
                icon: const Icon(Icons.flip_camera_android_outlined),
              ),
            ],
          ],
        ),
        if (_requestError != null) ...[
          const SizedBox(height: 12),
          _ErrorNote(message: _requestError!),
        ],
        const SizedBox(height: 12),
        const Text(
          'A match is a lead for a field check. Confirm the physical animal before acting on the record.',
          style: TextStyle(color: AppColors.muted, fontSize: 12, height: 1.4),
        ),
      ],
    );
  }

  Widget _setupCard() => Center(
    child: SingleChildScrollView(
      padding: const EdgeInsets.all(24),
      child: Card(
        child: Padding(
          padding: const EdgeInsets.all(24),
          child: Column(
            children: [
              const Icon(
                Icons.cloud_off_outlined,
                size: 42,
                color: AppColors.green,
              ),
              const SizedBox(height: 14),
              Text(
                'Connect your server',
                style: Theme.of(context).textTheme.titleLarge?.copyWith(
                  color: AppColors.ink,
                  fontWeight: FontWeight.w700,
                ),
              ),
              const SizedBox(height: 8),
              const Text(
                'Add the CattlePrint server address and bearer token in Settings before scanning or enrolling.',
                textAlign: TextAlign.center,
                style: TextStyle(color: AppColors.muted, height: 1.45),
              ),
              const SizedBox(height: 18),
              FilledButton.icon(
                onPressed: widget.onOpenSettings,
                icon: const Icon(Icons.settings_outlined),
                label: const Text('Open settings'),
              ),
            ],
          ),
        ),
      ),
    ),
  );
}

class _ResultRow extends StatelessWidget {
  const _ResultRow({required this.label, required this.value});
  final String label;
  final String value;

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.only(bottom: 8),
    child: Row(
      children: [
        SizedBox(
          width: 86,
          child: Text(label, style: const TextStyle(color: AppColors.muted)),
        ),
        Expanded(
          child: Text(
            value,
            style: const TextStyle(
              color: AppColors.ink,
              fontWeight: FontWeight.w600,
            ),
          ),
        ),
      ],
    ),
  );
}

class _ErrorNote extends StatelessWidget {
  const _ErrorNote({required this.message});
  final String message;

  @override
  Widget build(BuildContext context) => Container(
    width: double.infinity,
    padding: const EdgeInsets.all(14),
    decoration: BoxDecoration(
      color: const Color(0xFFF6E8E2),
      borderRadius: BorderRadius.circular(14),
    ),
    child: Text(
      message,
      style: const TextStyle(color: AppColors.danger, height: 1.4),
    ),
  );
}
