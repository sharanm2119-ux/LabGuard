// Alert rules: the server decides severity, category, who is alerted and the first steps.
// Edit this one file to change how LabGuard routes alerts.

export const ISSUE_TYPES = {
  fire: {
    label: 'Fire or smoke',
    category: 'safety',
    severity: 'critical',
    routedTo: ['safety', 'admin'],
    needsSystem: false,
    steps: [
      'Switch off main power to the lab',
      'Evacuate students by the nearest exit',
      'Use a CO₂ extinguisher, never water',
    ],
  },
  gas: {
    label: 'Gas leak',
    category: 'safety',
    severity: 'critical',
    routedTo: ['safety', 'admin'],
    needsSystem: false,
    steps: [
      'Do not use switches or flames',
      'Open windows and evacuate the lab',
      'Shut the gas valve if it is safe to reach',
    ],
  },
  electrical: {
    label: 'Electrical fault',
    category: 'safety',
    severity: 'critical',
    routedTo: ['safety', 'admin'],
    needsSystem: false,
    steps: [
      'Switch off at the MCB',
      'Do not touch the equipment',
      'Keep students away from the area',
    ],
  },
  medical: {
    label: 'Medical emergency',
    category: 'safety',
    severity: 'critical',
    routedTo: ['safety', 'admin'],
    needsSystem: false,
    steps: [
      'Call the campus first-aid number',
      'Do not move the person',
      'Send someone to meet help at the gate',
    ],
  },
  network: {
    label: 'Network down',
    category: 'it',
    severity: 'high',
    routedTo: ['admin'],
    needsSystem: true,
    steps: [
      'Check the LAN cable and switch port',
      'Ping the system IP from the admin console',
      'Move the student to a spare system',
    ],
  },
  crash: {
    label: 'System crash',
    category: 'it',
    severity: 'high',
    routedTo: ['admin'],
    needsSystem: true,
    steps: [
      'Note any error message on screen',
      'Restart the system once',
      'Move the student to a spare system',
    ],
  },
  hardware: {
    label: 'Hardware fault',
    category: 'it',
    severity: 'medium',
    routedTo: ['admin'],
    needsSystem: true,
    steps: [
      'Note the part: monitor, keyboard or mouse',
      'Swap it from spares if available',
      'Log the part for replacement',
    ],
  },
};

export const SEVERITY_RANK = { critical: 0, high: 1, medium: 2 };
export const STATUSES = ['raised', 'acknowledged', 'in_progress', 'resolved'];

// A system with this many incidents in REPEAT_WINDOW_DAYS is flagged for replacement.
export const REPEAT_THRESHOLD = 3;
export const REPEAT_WINDOW_DAYS = 30;

// Sensor: readings are 0-100 (% of the sensor's range). Two readings in a row at or
// above the threshold raise a Fire or smoke alert for the sensor's lab.
export const SENSOR_CONSECUTIVE = 2;
export const SENSOR_OFFLINE_MS = 8000;
