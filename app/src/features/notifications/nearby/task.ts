import { GeofencingEventType, type LocationRegion } from 'expo-location';
import * as TaskManager from 'expo-task-manager';

import { onNearbyRegion, TASK } from './reminders';
import { AREA, SPOT } from './rules';

// Expo can start the JS runtime without mounting a screen. Defining the task
// does not start monitoring. iOS also reports the initial state of each region.
TaskManager.defineTask<{ eventType: GeofencingEventType; region: LocationRegion }>(
  TASK,
  async ({ data, error, executionInfo }) => {
    if (error || executionInfo.appState !== 'background') return;
    const id = data?.region?.identifier;
    const leftArea = id === AREA && data.eventType === GeofencingEventType.Exit;
    const enteredSpot = id?.startsWith(SPOT) && data.eventType === GeofencingEventType.Enter;
    if (leftArea || enteredSpot) await onNearbyRegion(leftArea);
  },
);
