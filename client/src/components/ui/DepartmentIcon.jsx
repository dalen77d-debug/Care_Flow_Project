import {
  Activity,
  Baby,
  Bone,
  Brain,
  Eye,
  Flower2,
  HeartPulse,
  ScanFace,
  Smile,
  Stethoscope,
} from 'lucide-react';

const iconsByDepartment = {
  cardiology: HeartPulse,
  dentistry: Smile,
  dermatology: ScanFace,
  'general medicine': Stethoscope,
  gynecology: Flower2,
  neurology: Brain,
  ophthalmology: Eye,
  orthopedics: Bone,
  pediatrics: Baby,
  surgery: Activity,
};

export default function DepartmentIcon({ name, className = '' }) {
  const key = String(name || '').trim().toLowerCase();
  const Icon = iconsByDepartment[key] || Stethoscope;
  return <Icon className={className} strokeWidth={1.8} aria-hidden="true" focusable="false" />;
}
