import { WifiOff, MonitorX, Keyboard, Flame, Wind, Zap, HeartPulse, MonitorOff, ServerOff } from 'lucide-react';

// Display data for each issue type. Colours follow safety-sign meaning:
// periwinkle for IT faults, fire red for fire, gas and electrical, plum for medical.
export const ISSUE_UI = {
  network: { icon: WifiOff, tone: 'peri', short: 'Network down' },
  crash: { icon: MonitorX, tone: 'peri', short: 'System crash' },
  hardware: { icon: Keyboard, tone: 'peri', short: 'Hardware fault' },
  // Raised by the PC health agents, never picked by hand.
  offline: { icon: MonitorOff, tone: 'peri', short: 'PC not responding' },
  lab_down: { icon: ServerOff, tone: 'peri', short: 'Many PCs down' },
  fire: { icon: Flame, tone: 'fire', short: 'Fire or smoke' },
  gas: { icon: Wind, tone: 'fire', short: 'Gas leak' },
  electrical: { icon: Zap, tone: 'fire', short: 'Electrical fault' },
  medical: { icon: HeartPulse, tone: 'plum', short: 'Medical emergency' },
};

export const IT_TYPES = ['network', 'crash', 'hardware'];
export const SAFETY_TYPES = ['fire', 'gas', 'electrical', 'medical'];

export const TONE = {
  peri: { soft: 'bg-peri-soft', ink: 'text-peri-ink', solid: 'bg-peri', border: 'border-peri', ring: 'ring-peri' },
  fire: { soft: 'bg-fire-soft', ink: 'text-fire-ink', solid: 'bg-fire', border: 'border-fire', ring: 'ring-fire' },
  plum: { soft: 'bg-plum-soft', ink: 'text-plum-ink', solid: 'bg-plum', border: 'border-plum', ring: 'ring-plum' },
  saffron: { soft: 'bg-saffron-soft', ink: 'text-saffron-ink', solid: 'bg-saffron', border: 'border-saffron', ring: 'ring-saffron' },
  teal: { soft: 'bg-teal-soft', ink: 'text-teal-deep', solid: 'bg-teal', border: 'border-teal', ring: 'ring-teal' },
};

export const SEVERITY_UI = {
  critical: { label: 'Critical', tone: 'fire' },
  high: { label: 'High', tone: 'saffron' },
  medium: { label: 'Medium', tone: 'peri' },
};

export const STATUS_STEPS = [
  { key: 'raised', label: 'Raised', at: 'createdAt' },
  { key: 'acknowledged', label: 'Acknowledged', at: 'ackedAt' },
  { key: 'in_progress', label: 'In progress', at: 'progressAt' },
  { key: 'resolved', label: 'Resolved', at: 'resolvedAt' },
];
export const NEXT_ACTION = {
  raised: { status: 'acknowledged', label: 'Acknowledge' },
  acknowledged: { status: 'in_progress', label: 'Start work' },
  in_progress: { status: 'resolved', label: 'Mark resolved' },
};
