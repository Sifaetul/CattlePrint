/**
 * Native Android / Capacitor Bridge Utilities.
 * Safely degrades to standard Web APIs when running inside mobile Chrome / desktop browsers.
 */

import { Capacitor } from '@capacitor/core';
import { App as CapApp } from '@capacitor/app';
import { Camera, CameraResultType, CameraSource } from '@capacitor/camera';
import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics';
import { Network } from '@capacitor/network';
import { StatusBar, Style } from '@capacitor/status-bar';

export function isNativeApp() {
  return Capacitor.isNativePlatform();
}

export async function configureNativeStatusBar() {
  if (!isNativeApp()) return;
  try {
    await StatusBar.setOverlaysWebView({ overlay: false });
    await StatusBar.setStyle({ style: Style.Light });
    await StatusBar.setBackgroundColor({ color: '#F6F7F5' });
  } catch {
    // Ignore on unsupported devices
  }
}

export async function triggerHaptic(type = 'light') {
  try {
    if (isNativeApp()) {
      if (type === 'success') {
        await Haptics.notification({ type: NotificationType.Success });
      } else if (type === 'error') {
        await Haptics.notification({ type: NotificationType.Error });
      } else if (type === 'medium') {
        await Haptics.impact({ style: ImpactStyle.Medium });
      } else {
        await Haptics.impact({ style: ImpactStyle.Light });
      }
      return;
    }
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(type === 'success' ? [18, 40, 22] : type === 'error' ? [40, 30, 40] : 12);
    }
  } catch {
    // Never crash on haptic unavailability
  }
}

export async function captureWithNativeCamera(source = 'camera') {
  if (!isNativeApp()) return null;
  const photo = await Camera.getPhoto({
    quality: 90,
    allowEditing: false,
    resultType: CameraResultType.Uri,
    source: source === 'gallery' ? CameraSource.Photos : CameraSource.Camera,
    correctOrientation: true,
    width: 1440,
  });

  if (!photo.webPath) return null;
  const res = await fetch(photo.webPath);
  const blob = await res.blob();
  return new File([blob], source === 'gallery' ? 'gallery.jpg' : 'camera.jpg', {
    type: blob.type || 'image/jpeg',
  });
}

export function subscribeNetworkStatus(onChange) {
  let capListener = null;

  const updateFromNavigator = () => {
    if (typeof navigator !== 'undefined') {
      onChange(Boolean(navigator.onLine));
    }
  };

  window.addEventListener('online', updateFromNavigator);
  window.addEventListener('offline', updateFromNavigator);

  if (isNativeApp()) {
    Network.getStatus()
      .then((s) => onChange(Boolean(s.connected)))
      .catch(() => {});
    Network.addListener('networkStatusChange', (s) => {
      onChange(Boolean(s.connected));
    })
      .then((handle) => {
        capListener = handle;
      })
      .catch(() => {});
  }

  return () => {
    window.removeEventListener('online', updateFromNavigator);
    window.removeEventListener('offline', updateFromNavigator);
    if (capListener?.remove) {
      capListener.remove();
    }
  };
}

export function registerAndroidBackButton(onBackPress) {
  if (!isNativeApp()) return () => {};
  let handle = null;
  CapApp.addListener('backButton', ({ canGoBack }) => {
    const handled = onBackPress();
    if (!handled && !canGoBack) {
      CapApp.exitApp();
    }
  })
    .then((h) => {
      handle = h;
    })
    .catch(() => {});

  return () => {
    if (handle?.remove) handle.remove();
  };
}
