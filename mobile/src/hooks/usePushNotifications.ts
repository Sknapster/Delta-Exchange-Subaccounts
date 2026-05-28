import { useEffect, useRef } from 'react';
import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import * as Device from 'expo-device';
import Constants from 'expo-constants';
import { api } from '../api/client';

// Show notifications even while the app is foregrounded.
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
    // Legacy fields for older SDKs:
    shouldShowAlert: true,
  } as any),
});

async function registerForPush(): Promise<string | null> {
  if (!Device.isDevice) return null; // Push doesn't work on simulators.

  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('default', {
      name: 'Default',
      importance: Notifications.AndroidImportance.HIGH,
      vibrationPattern: [0, 250, 250, 250],
    });
  }

  const existing = await Notifications.getPermissionsAsync();
  let status = existing.status;
  if (status !== 'granted') {
    const req = await Notifications.requestPermissionsAsync();
    status = req.status;
  }
  if (status !== 'granted') return null;

  const projectId =
    (Constants.expoConfig?.extra as any)?.eas?.projectId ||
    (Constants as any)?.easConfig?.projectId;
  try {
    const token = await Notifications.getExpoPushTokenAsync(
      projectId ? { projectId } : undefined
    );
    return token.data;
  } catch (e) {
    console.warn('Failed to get Expo push token:', (e as Error).message);
    return null;
  }
}

/**
 * Registers the device for push notifications and posts the Expo push token
 * to the backend. Should be called once after the user is authenticated.
 */
export function usePushNotifications(authed: boolean) {
  const registered = useRef(false);

  useEffect(() => {
    if (!authed || registered.current) return;
    registered.current = true;
    (async () => {
      const token = await registerForPush();
      if (!token) return;
      try {
        await api.post('/api/devices', { expo_push_token: token });
      } catch (e) {
        console.warn('Failed to register push token with backend:', (e as Error).message);
      }
    })();
  }, [authed]);
}
