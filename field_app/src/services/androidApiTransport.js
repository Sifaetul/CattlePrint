import { Capacitor, CapacitorHttp } from '@capacitor/core';

async function encodeFile(file) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  let binary = '';
  for (let offset = 0; offset < bytes.length; offset += 8192) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + 8192));
  }
  return btoa(binary);
}

export function createAndroidApiTransport(send = (options) => CapacitorHttp.request(options)) {
  return async (url, { method, headers, body, timeoutMs }) => {
    if (new URL(url).protocol !== 'https:') {
      throw new Error('Use an HTTPS API address on Android.');
    }
    const options = {
      url,
      method,
      headers: { ...headers },
      connectTimeout: timeoutMs,
      readTimeout: timeoutMs,
      disableRedirects: true,
      responseType: 'text',
    };
    if (body instanceof FormData) {
      options.headers['Content-Type'] = 'multipart/form-data';
      options.dataType = 'formData';
      options.data = [];
      for (const [key, value] of body.entries()) {
        options.data.push(typeof value === 'string'
          ? { key, value, type: 'string' }
          : {
              key,
              value: await encodeFile(value),
              type: 'base64File',
              contentType: value.type || 'image/jpeg',
              fileName: 'cattle-photo.jpg',
            });
      }
    }

    const response = await send(options);
    const responseHeaders = new Headers(response.headers);
    return {
      ok: response.status >= 200 && response.status < 300,
      status: response.status,
      headers: responseHeaders,
      text: async () => typeof response.data === 'string'
        ? response.data
        : JSON.stringify(response.data),
    };
  };
}

const androidRequest = createAndroidApiTransport();

export function apiTransport(url, options) {
  return Capacitor.getPlatform() === 'android'
    ? androidRequest(url, options)
    : fetch(url, { ...options, redirect: 'error' });
}
