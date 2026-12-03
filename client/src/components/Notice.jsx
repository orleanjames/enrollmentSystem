import { AlertCircle, CheckCircle2, Info } from 'lucide-react';

export default function Notice({ type = 'info', children }) {
  const styles = {
    info: 'border-blue-200 bg-blue-50 text-blue-800',
    success: 'border-school-200 bg-school-50 text-school-800',
    error: 'border-red-200 bg-red-50 text-red-800',
    warning: 'border-amber-200 bg-amber-50 text-amber-800'
  };
  const Icon = type === 'success' ? CheckCircle2 : type === 'error' ? AlertCircle : Info;
  return <div className={`flex items-start gap-2 rounded-xl border px-4 py-3 text-sm ${styles[type]}`}><Icon className="mt-0.5 shrink-0" size={17} /> <div>{children}</div></div>;
}
