import { useSyncExternalStore } from 'react';
import {
  notificationHistory,
  notificationSettings,
  subscribeNotifications,
} from './notification-center';

export const useNotifications = () =>
  useSyncExternalStore(subscribeNotifications, notificationHistory);
export const useNotificationSettings = () =>
  useSyncExternalStore(subscribeNotifications, notificationSettings);
