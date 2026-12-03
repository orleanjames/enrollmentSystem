export default function StatusBadge({ status }) {
  const value = String(status || 'unknown').toLowerCase();
  const styles = {
    pending: 'bg-amber-50 text-amber-700 ring-amber-200',
    cleared: 'bg-green-50 text-green-700 ring-green-200',
    not_required: 'bg-gray-100 text-gray-600 ring-gray-200',
    enrolled: 'bg-school-50 text-school-700 ring-school-200',
    not_enrolled: 'bg-red-50 text-red-700 ring-red-200',
    posted: 'bg-school-50 text-school-700 ring-school-200'
  };
  return <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-bold capitalize ring-1 ring-inset ${styles[value] || 'bg-gray-100 text-gray-600 ring-gray-200'}`}>{value.replace('_', ' ')}</span>;
}
