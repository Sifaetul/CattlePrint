import 'dart:io';

import 'package:flutter/material.dart';
import 'package:image_picker/image_picker.dart';

import '../services/api_service.dart';
import '../theme.dart';

class RegisterScreen extends StatefulWidget {
  const RegisterScreen({
    super.key,
    required this.settingsVersion,
    required this.onOpenSettings,
  });

  final int settingsVersion;
  final VoidCallback onOpenSettings;

  @override
  State<RegisterScreen> createState() => _RegisterScreenState();
}

class _RegisterScreenState extends State<RegisterScreen> {
  final _formKey = GlobalKey<FormState>();
  final _tag = TextEditingController();
  final _breed = TextEditingController();
  final _color = TextEditingController();
  final _policy = TextEditingController();
  String? _farmId;
  String _gender = 'FEMALE';
  XFile? _image;
  List<dynamic> _farms = [];
  bool _loadingFarms = true;
  bool _submitting = false;
  String? _loadError;

  @override
  void initState() {
    super.initState();
    _loadFarms();
  }

  @override
  void didUpdateWidget(covariant RegisterScreen oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.settingsVersion != widget.settingsVersion) _loadFarms();
  }

  Future<void> _loadFarms() async {
    setState(() {
      _loadingFarms = true;
      _loadError = null;
    });
    try {
      final farms = await ApiService.getFarms();
      if (!mounted) return;
      setState(() {
        _farms = farms;
        if (_farmId == null || !farms.any((farm) => farm['id'] == _farmId)) {
          _farmId = farms.isEmpty ? null : farms.first['id'].toString();
        }
      });
    } catch (error) {
      if (mounted) setState(() => _loadError = error.toString());
    } finally {
      if (mounted) setState(() => _loadingFarms = false);
    }
  }

  Future<void> _addFarm() async {
    final farm = await showDialog<Map<String, dynamic>>(
      context: context,
      builder: (_) => const _AddFarmDialog(),
    );
    if (farm == null || !mounted) return;
    await _loadFarms();
    if (mounted) setState(() => _farmId = farm['id'].toString());
  }

  Future<void> _pickImage(ImageSource source) async {
    try {
      final image = await ImagePicker().pickImage(
        source: source,
        imageQuality: 90,
      );
      if (image != null && mounted) setState(() => _image = image);
    } catch (_) {
      if (mounted) {
        _showMessage(
          'The photo could not be opened. Check camera or photo access.',
        );
      }
    }
  }

  Future<void> _choosePhoto() async {
    final source = await showModalBottomSheet<ImageSource>(
      context: context,
      showDragHandle: true,
      builder: (context) => SafeArea(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            ListTile(
              leading: const Icon(Icons.camera_alt_outlined),
              title: const Text('Take a photo'),
              onTap: () => Navigator.pop(context, ImageSource.camera),
            ),
            ListTile(
              leading: const Icon(Icons.photo_library_outlined),
              title: const Text('Choose from photos'),
              onTap: () => Navigator.pop(context, ImageSource.gallery),
            ),
            const SizedBox(height: 10),
          ],
        ),
      ),
    );
    if (source != null) await _pickImage(source);
  }

  Future<void> _submit() async {
    if (!(_formKey.currentState?.validate() ?? false)) return;
    if (_farmId == null) {
      _showMessage('Add or select a farm before enrolling cattle.');
      return;
    }
    if (_image == null) {
      _showMessage('Add a clear, close muzzle photo to continue.');
      return;
    }

    setState(() => _submitting = true);
    try {
      final response = await ApiService.registerCattle(
        farmId: _farmId!,
        tagNumber: _tag.text,
        breed: _breed.text,
        gender: _gender,
        color: _color.text,
        insurancePolicy: _policy.text,
        imageFile: _image!,
      );
      if (!mounted) return;
      _showMessage(response['message']?.toString() ?? 'Cattle enrolled.');
      _tag.clear();
      _breed.clear();
      _color.clear();
      _policy.clear();
      setState(() => _image = null);
    } catch (error) {
      if (mounted) _showMessage('Enrollment failed: $error');
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }

  void _showMessage(String message) {
    ScaffoldMessenger.of(
      context,
    ).showSnackBar(SnackBar(content: Text(message)));
  }

  @override
  void dispose() {
    _tag.dispose();
    _breed.dispose();
    _color.dispose();
    _policy.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return ListView(
      padding: const EdgeInsets.fromLTRB(18, 8, 18, 28),
      children: [
        const _FormIntro(),
        const SizedBox(height: 16),
        Card(
          child: Padding(
            padding: const EdgeInsets.all(18),
            child: Form(
              key: _formKey,
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Row(
                    children: [
                      Expanded(
                        child: Text(
                          'Farm',
                          style: Theme.of(context).textTheme.titleMedium
                              ?.copyWith(
                                color: AppColors.ink,
                                fontWeight: FontWeight.w700,
                              ),
                        ),
                      ),
                      TextButton.icon(
                        onPressed: _loadingFarms ? null : _addFarm,
                        icon: const Icon(Icons.add_rounded, size: 19),
                        label: const Text('Add farm'),
                      ),
                    ],
                  ),
                  const SizedBox(height: 8),
                  if (_loadingFarms)
                    const LinearProgressIndicator()
                  else if (_farms.isNotEmpty)
                    DropdownButtonFormField<String>(
                      initialValue: _farmId,
                      decoration: const InputDecoration(
                        labelText: 'Select farm',
                      ),
                      items: _farms
                          .map(
                            (farm) => DropdownMenuItem<String>(
                              value: farm['id'].toString(),
                              child: Text(
                                farm['name']?.toString() ?? 'Unnamed farm',
                                overflow: TextOverflow.ellipsis,
                              ),
                            ),
                          )
                          .toList(),
                      onChanged: (value) => setState(() => _farmId = value),
                      validator: (value) =>
                          value == null ? 'Select a farm' : null,
                    )
                  else
                    _FarmState(
                      error: _loadError,
                      onOpenSettings: widget.onOpenSettings,
                      onAddFarm: _addFarm,
                      onRetry: _loadFarms,
                    ),
                  const SizedBox(height: 14),
                  TextFormField(
                    controller: _tag,
                    textCapitalization: TextCapitalization.characters,
                    decoration: const InputDecoration(
                      labelText: 'Cattle tag or ID',
                    ),
                    validator: (value) => value == null || value.trim().isEmpty
                        ? 'Enter the cattle tag'
                        : null,
                  ),
                  const SizedBox(height: 12),
                  TextFormField(
                    controller: _breed,
                    textCapitalization: TextCapitalization.words,
                    decoration: const InputDecoration(labelText: 'Breed'),
                    validator: (value) => value == null || value.trim().isEmpty
                        ? 'Enter the breed'
                        : null,
                  ),
                  const SizedBox(height: 12),
                  DropdownButtonFormField<String>(
                    initialValue: _gender,
                    decoration: const InputDecoration(labelText: 'Gender'),
                    items: const [
                      DropdownMenuItem(value: 'FEMALE', child: Text('Female')),
                      DropdownMenuItem(value: 'MALE', child: Text('Male')),
                    ],
                    onChanged: (value) =>
                        setState(() => _gender = value ?? 'FEMALE'),
                  ),
                  const SizedBox(height: 12),
                  TextFormField(
                    controller: _color,
                    decoration: const InputDecoration(
                      labelText: 'Colour (optional)',
                    ),
                  ),
                  const SizedBox(height: 12),
                  TextFormField(
                    controller: _policy,
                    decoration: const InputDecoration(
                      labelText: 'Insurance policy (optional)',
                    ),
                  ),
                  const SizedBox(height: 18),
                  OutlinedButton.icon(
                    onPressed: _submitting ? null : _choosePhoto,
                    icon: Icon(
                      _image == null
                          ? Icons.add_a_photo_outlined
                          : Icons.check_circle_outline,
                    ),
                    label: Text(
                      _image == null
                          ? 'Add muzzle photo'
                          : 'Choose a different photo',
                    ),
                  ),
                  if (_image != null) ...[
                    const SizedBox(height: 12),
                    ClipRRect(
                      borderRadius: BorderRadius.circular(14),
                      child: Image.file(
                        File(_image!.path),
                        height: 190,
                        fit: BoxFit.cover,
                      ),
                    ),
                  ],
                  const SizedBox(height: 18),
                  FilledButton.icon(
                    onPressed: _submitting ? null : _submit,
                    icon: _submitting
                        ? const SizedBox.square(
                            dimension: 18,
                            child: CircularProgressIndicator(
                              strokeWidth: 2,
                              color: Colors.white,
                            ),
                          )
                        : const Icon(Icons.pets_outlined),
                    label: Text(_submitting ? 'Enrolling' : 'Enroll cattle'),
                  ),
                ],
              ),
            ),
          ),
        ),
      ],
    );
  }
}

class _FormIntro extends StatelessWidget {
  const _FormIntro();

  @override
  Widget build(BuildContext context) => const Padding(
    padding: EdgeInsets.symmetric(horizontal: 2),
    child: Text(
      'Add the animal details and a clear photo of its nose. Keep the muzzle centered and close enough to see the natural ridges.',
      style: TextStyle(color: AppColors.muted, height: 1.45),
    ),
  );
}

class _FarmState extends StatelessWidget {
  const _FarmState({
    required this.error,
    required this.onOpenSettings,
    required this.onAddFarm,
    required this.onRetry,
  });

  final String? error;
  final VoidCallback onOpenSettings;
  final VoidCallback onAddFarm;
  final VoidCallback onRetry;

  @override
  Widget build(BuildContext context) {
    if (error != null && error!.contains('Settings')) {
      return Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const Text(
            'Connect the app to your CattlePrint server first.',
            style: TextStyle(color: AppColors.muted),
          ),
          const SizedBox(height: 10),
          OutlinedButton.icon(
            onPressed: onOpenSettings,
            icon: const Icon(Icons.settings_outlined),
            label: const Text('Open settings'),
          ),
        ],
      );
    }
    if (error != null) {
      return Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(error!, style: const TextStyle(color: AppColors.danger)),
          TextButton.icon(
            onPressed: onRetry,
            icon: const Icon(Icons.refresh),
            label: const Text('Try again'),
          ),
        ],
      );
    }
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        const Text(
          'No farm has been added to this account yet.',
          style: TextStyle(color: AppColors.muted),
        ),
        const SizedBox(height: 10),
        OutlinedButton.icon(
          onPressed: onAddFarm,
          icon: const Icon(Icons.add_business_outlined),
          label: const Text('Add your first farm'),
        ),
      ],
    );
  }
}

class _AddFarmDialog extends StatefulWidget {
  const _AddFarmDialog();

  @override
  State<_AddFarmDialog> createState() => _AddFarmDialogState();
}

class _AddFarmDialogState extends State<_AddFarmDialog> {
  final _key = GlobalKey<FormState>();
  final _name = TextEditingController();
  final _owner = TextEditingController();
  final _phone = TextEditingController();
  final _district = TextEditingController();
  final _upazila = TextEditingController();
  bool _saving = false;
  String? _error;

  Future<void> _save() async {
    if (!(_key.currentState?.validate() ?? false)) return;
    setState(() {
      _saving = true;
      _error = null;
    });
    try {
      final farm = await ApiService.createFarm(
        name: _name.text,
        ownerName: _owner.text,
        phone: _phone.text,
        district: _district.text,
        upazila: _upazila.text,
      );
      if (mounted) Navigator.pop(context, farm);
    } catch (error) {
      if (mounted) setState(() => _error = error.toString());
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  @override
  void dispose() {
    _name.dispose();
    _owner.dispose();
    _phone.dispose();
    _district.dispose();
    _upazila.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => AlertDialog(
    title: const Text('Add a farm'),
    content: Form(
      key: _key,
      child: SingleChildScrollView(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            TextFormField(
              controller: _name,
              decoration: const InputDecoration(labelText: 'Farm name'),
              validator: _required,
            ),
            const SizedBox(height: 10),
            TextFormField(
              controller: _owner,
              decoration: const InputDecoration(labelText: 'Owner name'),
              validator: _required,
            ),
            const SizedBox(height: 10),
            TextFormField(
              controller: _phone,
              keyboardType: TextInputType.phone,
              decoration: const InputDecoration(labelText: 'Phone number'),
              validator: _required,
            ),
            const SizedBox(height: 10),
            TextFormField(
              controller: _district,
              decoration: const InputDecoration(
                labelText: 'District (optional)',
              ),
            ),
            const SizedBox(height: 10),
            TextFormField(
              controller: _upazila,
              decoration: const InputDecoration(
                labelText: 'Upazila (optional)',
              ),
            ),
            if (_error != null) ...[
              const SizedBox(height: 12),
              Align(
                alignment: Alignment.centerLeft,
                child: Text(
                  _error!,
                  style: const TextStyle(color: AppColors.danger),
                ),
              ),
            ],
          ],
        ),
      ),
    ),
    actions: [
      TextButton(
        onPressed: _saving ? null : () => Navigator.pop(context),
        child: const Text('Cancel'),
      ),
      FilledButton(
        onPressed: _saving ? null : _save,
        child: Text(_saving ? 'Saving' : 'Save farm'),
      ),
    ],
  );

  String? _required(String? value) =>
      value == null || value.trim().isEmpty ? 'Required' : null;
}
