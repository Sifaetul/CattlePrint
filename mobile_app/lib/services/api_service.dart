import 'dart:async';
import 'dart:convert';
import 'dart:io';

import 'package:flutter/foundation.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:http/http.dart' as http;
import 'package:image_picker/image_picker.dart';
import 'package:shared_preferences/shared_preferences.dart';

class ApiException implements Exception {
  const ApiException(this.message);

  final String message;

  @override
  String toString() => message;
}

abstract final class ApiService {
  static const _baseUrlKey = 'api_base_url';
  static const _tokenKey = 'api_access_token';
  static const _secureStorage = FlutterSecureStorage();
  static final _client = http.Client();

  static Future<String> readBaseUrl() async {
    final preferences = await SharedPreferences.getInstance();
    return preferences.getString(_baseUrlKey) ?? '';
  }

  static Future<String> readAccessToken() async =>
      await _secureStorage.read(key: _tokenKey) ?? '';

  static Future<void> removeAccessToken() async =>
      _secureStorage.delete(key: _tokenKey);

  static Future<bool> isConfigured() async {
    final baseUrl = await readBaseUrl();
    final token = await readAccessToken();
    return baseUrl.isNotEmpty && token.isNotEmpty;
  }

  static Future<void> saveSettings({
    required String baseUrl,
    required String accessToken,
  }) async {
    final uri = _validateBaseUrl(baseUrl);
    if (accessToken.trim().length < 32) {
      throw const ApiException(
        'Enter the API bearer token supplied by the server administrator.',
      );
    }

    final preferences = await SharedPreferences.getInstance();
    await preferences.setString(
      _baseUrlKey,
      '${uri.scheme}://${uri.authority}',
    );
    await _secureStorage.write(key: _tokenKey, value: accessToken.trim());
    _cachedBaseUrl = '${uri.scheme}://${uri.authority}';
  }

  static Uri _validateBaseUrl(String value) {
    final normalized = value.trim().replaceFirst(RegExp(r'/+$'), '');
    final uri = Uri.tryParse(normalized);
    if (uri == null ||
        !uri.hasAuthority ||
        uri.host.isEmpty ||
        uri.hasQuery ||
        uri.hasFragment ||
        uri.userInfo.isNotEmpty) {
      throw const ApiException(
        'Enter the server address, such as https://api.example.com.',
      );
    }
    if (uri.path.isNotEmpty && uri.path != '/') {
      throw const ApiException('Enter the server address without an API path.');
    }
    if (uri.scheme != 'https' && !(kDebugMode && uri.scheme == 'http')) {
      throw const ApiException('Use an HTTPS server address in this build.');
    }
    return uri;
  }

  static Future<Uri> _uri(
    String path, {
    Map<String, String>? queryParameters,
  }) async {
    final baseUrl = await readBaseUrl();
    if (baseUrl.isEmpty) {
      throw const ApiException(
        'Set the server address and API token in Settings first.',
      );
    }
    final validated = _validateBaseUrl(baseUrl);
    _cachedBaseUrl = '${validated.scheme}://${validated.authority}';
    return Uri.parse(
      '${_cachedBaseUrl!}/api/v1$path',
    ).replace(queryParameters: queryParameters);
  }

  static String? _cachedBaseUrl;

  static Future<Map<String, String>> _authorizedHeaders() async {
    final token = await readAccessToken();
    if (token.isEmpty) {
      throw const ApiException('Set the API bearer token in Settings first.');
    }
    return {'Authorization': 'Bearer $token'};
  }

  static Future<Map<String, dynamic>> checkHealth(String baseUrl) async {
    final validated = _validateBaseUrl(baseUrl);
    final uri = Uri.parse(
      '${validated.scheme}://${validated.authority}/api/v1/health',
    );
    try {
      final response = await _client
          .get(uri)
          .timeout(const Duration(seconds: 15));
      final decoded = _decodeObject(response.body);
      if (response.statusCode == 200 || response.statusCode == 503) {
        return decoded;
      }
      throw ApiException(_responseMessage(response));
    } on SocketException {
      throw const ApiException(
        'Could not reach the server. Check the address and connection.',
      );
    } on HttpException {
      throw const ApiException('The server returned an invalid response.');
    } on TimeoutException {
      throw const ApiException(
        'The server did not respond in time. Try again when the connection is stable.',
      );
    }
  }

  static Future<Map<String, dynamic>> identifyCattle(XFile imageFile) async {
    final request = http.MultipartRequest(
      'POST',
      await _uri('/biometrics/identify', queryParameters: const {'top_k': '3'}),
    );
    request.headers.addAll(await _authorizedHeaders());
    request.files.add(
      await http.MultipartFile.fromPath('file', imageFile.path),
    );
    final response = await _sendMultipart(request);
    return _decodeResponseObject(response);
  }

  static Future<Map<String, dynamic>> registerCattle({
    required String farmId,
    required String tagNumber,
    required String breed,
    required String gender,
    required String color,
    required String insurancePolicy,
    required XFile imageFile,
  }) async {
    final request = http.MultipartRequest(
      'POST',
      await _uri('/biometrics/register-cattle'),
    );
    request.headers.addAll(await _authorizedHeaders());
    request.fields.addAll({
      'farm_id': farmId,
      'tag_number': tagNumber.trim(),
      'breed': breed.trim(),
      'gender': gender,
      if (color.trim().isNotEmpty) 'color': color.trim(),
      if (insurancePolicy.trim().isNotEmpty)
        'insurance_policy_no': insurancePolicy.trim(),
    });
    request.files.add(
      await http.MultipartFile.fromPath('file', imageFile.path),
    );
    final response = await _sendMultipart(request);
    return _decodeResponseObject(response);
  }

  static Future<List<dynamic>> getFarms() async {
    final response = await _client
        .get(await _uri('/farms/'), headers: await _authorizedHeaders())
        .timeout(const Duration(seconds: 20));
    return _decodeResponseList(response);
  }

  static Future<Map<String, dynamic>> createFarm({
    required String name,
    required String ownerName,
    required String phone,
    required String district,
    required String upazila,
  }) async {
    final response = await _client
        .post(
          await _uri('/farms/'),
          headers: {
            ...await _authorizedHeaders(),
            'Content-Type': 'application/json',
          },
          body: jsonEncode({
            'name': name.trim(),
            'owner_name': ownerName.trim(),
            'phone': phone.trim(),
            if (district.trim().isNotEmpty) 'district': district.trim(),
            if (upazila.trim().isNotEmpty) 'upazila': upazila.trim(),
          }),
        )
        .timeout(const Duration(seconds: 20));
    return _decodeResponseObject(response);
  }

  static Future<List<dynamic>> getCattleRegistry() async {
    final response = await _client
        .get(await _uri('/cattle/'), headers: await _authorizedHeaders())
        .timeout(const Duration(seconds: 20));
    return _decodeResponseList(response);
  }

  static Future<http.Response> _sendMultipart(
    http.MultipartRequest request,
  ) async {
    try {
      final streamed = await _client
          .send(request)
          .timeout(const Duration(seconds: 75));
      return await http.Response.fromStream(
        streamed,
      ).timeout(const Duration(seconds: 15));
    } on SocketException {
      throw const ApiException(
        'Could not reach the server. Check the address and connection.',
      );
    } on HttpException {
      throw const ApiException('The server returned an invalid response.');
    } on TimeoutException {
      throw const ApiException(
        'The request took too long. Try again when the connection is stable.',
      );
    }
  }

  static Map<String, dynamic> _decodeResponseObject(http.Response response) {
    if (response.statusCode < 200 || response.statusCode >= 300) {
      throw ApiException(_responseMessage(response));
    }
    return _decodeObject(response.body);
  }

  static List<dynamic> _decodeResponseList(http.Response response) {
    if (response.statusCode < 200 || response.statusCode >= 300) {
      throw ApiException(_responseMessage(response));
    }
    final decoded = jsonDecode(response.body);
    if (decoded is! List) {
      throw const ApiException('The server returned an unexpected response.');
    }
    return decoded;
  }

  static Map<String, dynamic> _decodeObject(String body) {
    final decoded = jsonDecode(body);
    if (decoded is! Map<String, dynamic>) {
      throw const ApiException('The server returned an unexpected response.');
    }
    return decoded;
  }

  static String _responseMessage(http.Response response) {
    try {
      final decoded = jsonDecode(response.body);
      if (decoded is Map) {
        final detail = decoded['detail'] ?? decoded['message'];
        if (detail is String && detail.isNotEmpty && detail.length <= 240) {
          return detail;
        }
      }
    } on FormatException {
      // Fall through to a short status-based message for non-JSON responses.
    }
    return switch (response.statusCode) {
      401 => 'The API token was not accepted. Check Settings.',
      413 => 'The selected photo is too large. Choose a smaller image.',
      422 => 'The photo or form details need attention.',
      503 =>
        'The service is not ready yet. Check the server model and configuration.',
      _ => 'The request failed with status ${response.statusCode}.',
    };
  }
}
