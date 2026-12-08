// Alert rules: the server decides severity, category, who is alerted and the steps.
// Each type has two sets of steps: instructorSteps are the precautions the instructor takes
// in the lab; steps are the responder's own steps (network admin for IT, safety officer for
// emergencies).
// Edit this one file to change how LabGuard routes alerts.

export const ISSUE_TYPES = {
  fire: {
    label: 'Fire or smoke',
    category: 'safety',
    severity: 'critical',
    routedTo: ['safety', 'admin'],
    needsSystem: false,
    // On the instructor's phone: what to do in the lab right now.
    instructorSteps: [
      'Evacuate students by the nearest exit',
      'Switch off main power if it is safe to reach',
      'Count your students outside and wait for the safety officer',
    ],
    // On the safety officer's screen: their own response.
    steps: [
      'Bring a CO₂ extinguisher, never water',
      'Check the lab is empty and the power is off',
      'Call the fire service if the fire is spreading',
    ],
  },
  gas: {
    label: 'Gas leak',
    category: 'safety',
    severity: 'critical',
    routedTo: ['safety', 'admin'],
    needsSystem: false,
    // On the instructor's phone: what to do in the lab right now.
    instructorSteps: [
      'Do not use switches, phones or flames',
      'Open the windows and evacuate students',
      'Shut the gas valve only if it is safe to reach',
    ],
    // On the safety officer's screen: their own response.
    steps: [
      'Shut the main gas supply to the lab',
      'Keep everyone out until the air is clear',
      'Find the leak before anyone goes back in',
    ],
  },
  electrical: {
    label: 'Electrical fault',
    category: 'safety',
    severity: 'critical',
    routedTo: ['safety', 'admin'],
    needsSystem: false,
    // On the instructor's phone: what to do in the lab right now.
    instructorSteps: [
      'Do not touch the equipment, or anyone in contact with it',
      'Switch off at the MCB if it is safe to reach',
      'Keep students away from the area',
    ],
    // On the safety officer's screen: their own response.
    steps: [
      'Isolate the lab at the distribution board',
      'Check that no one has had a shock',
      'Call the electrician before power goes back on',
    ],
  },
  medical: {
    label: 'Medical emergency',
    category: 'safety',
    severity: 'critical',
    routedTo: ['safety', 'admin'],
    needsSystem: false,
    // On the instructor's phone: what to do in the lab right now.
    instructorSteps: [
      'Call the campus first-aid number',
      'Do not move the person unless they are in danger',
      'Send a student to meet help at the lab door',
    ],
    // On the safety officer's screen: their own response.
    steps: [
      'Bring the first-aid kit to the lab',
      'Call an ambulance if the person is unconscious',
      'Record what happened once the person is safe',
    ],
  },
  network: {
    label: 'Network down',
    category: 'it',
    severity: 'high',
    routedTo: ['admin'],
    needsSystem: true,
    // On the instructor's phone: what to do in the lab right now.
    instructorSteps: [
      'Move the student to a spare system',
      'Ask the student to save their work on the PC',
      'Do not unplug or restart the network switch',
    ],
    // On the network admin's screen: their own response.
    steps: [
      'Check the LAN cable and switch port',
      'Ping the system IP from the dashboard',
      'Replace the cable or change the port if faulty',
    ],
  },
  crash: {
    label: 'System crash',
    category: 'it',
    severity: 'high',
    routedTo: ['admin'],
    needsSystem: true,
    // On the instructor's phone: what to do in the lab right now.
    instructorSteps: [
      'Note any error message on the screen',
      'Restart the system once, no more',
      'Move the student to a spare system if it fails again',
    ],
    // On the network admin's screen: their own response.
    steps: [
      'Read the error the instructor noted',
      'Ping the system IP from the dashboard',
      'Check the disk and memory if it keeps crashing',
    ],
  },
  hardware: {
    label: 'Hardware fault',
    category: 'it',
    severity: 'medium',
    routedTo: ['admin'],
    needsSystem: true,
    // On the instructor's phone: what to do in the lab right now.
    instructorSteps: [
      'Note the part: monitor, keyboard or mouse',
      'Swap it from the lab spares if there are any',
      'Move the student to a spare system',
    ],
    // On the network admin's screen: their own response.
    steps: [
      'Bring a replacement part to the lab',
      'Test the system after the swap',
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
