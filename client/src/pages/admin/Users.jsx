import { useEffect, useState } from 'react';
import { Search, ShieldCheck, UserX } from 'lucide-react';
import { adminApi } from '../../api/index.js';
import { useToast } from '../../context/ToastContext.jsx';
import Button from '../../components/ui/Button.jsx';
import { Badge, EmptyState, ErrorState, PageLoader } from '../../components/ui/Feedback.jsx';
import { getApiErrorMessage } from '../../utils/format.js';

const roles = ['', 'customer', 'host', 'admin'];

export default function AdminUsers() {
  const { toast } = useToast();
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [role, setRole] = useState('');
  const [changingId, setChangingId] = useState(null);

  async function loadUsers() {
    setLoading(true);
    setError('');
    try {
      const response = await adminApi.listUsers({ search, role, limit: 50 });
      setUsers(response.data || []);
    } catch (requestError) {
      setError(requestError.message || 'Could not load users.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    const timer = window.setTimeout(loadUsers, 300);
    return () => window.clearTimeout(timer);
  }, [search, role]);

  async function toggleUser(user) {
    setChangingId(user._id);
    try {
      await adminApi.setUserStatus(user._id, !user.isActive);
      toast(user.isActive ? 'User blocked.' : 'User unblocked.');
      await loadUsers();
    } catch (requestError) {
      toast(getApiErrorMessage(requestError), 'error');
    } finally {
      setChangingId(null);
    }
  }

  if (loading && users.length === 0) return <PageLoader label="Loading users…" />;
  if (error) return <ErrorState message={error} onRetry={loadUsers} />;

  return (
    <div>
      <div>
        <p className="eyebrow">Admin console</p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight">Users</h1>
        <p className="mt-2 text-sm text-ink-soft">Search accounts, inspect roles and block abusive users.</p>
      </div>

      <div className="mt-6 flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-soft" />
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search by name or email"
            className="input pl-10"
          />
        </div>
        <select value={role} onChange={(event) => setRole(event.target.value)} className="input max-w-[180px]" aria-label="Filter by role">
          {roles.map((value) => <option key={value} value={value}>{value ? value : 'All roles'}</option>)}
        </select>
      </div>

      {users.length === 0 ? (
        <div className="mt-6">
          <EmptyState icon={UserX} title="No users found" description="Try a different search term or role." />
        </div>
      ) : (
        <div className="mt-6 card overflow-hidden">
          <div className="hidden grid-cols-[1.4fr_1fr_0.7fr_0.7fr_auto] gap-4 border-b border-line bg-canvas px-5 py-3 text-xs font-semibold uppercase tracking-wide text-ink-soft lg:grid">
            <span>User</span><span>Email</span><span>Role</span><span>Status</span><span>Action</span>
          </div>
          {users.map((user) => (
            <div key={user._id} className="grid gap-3 border-b border-line px-5 py-4 last:border-b-0 lg:grid-cols-[1.4fr_1fr_0.7fr_0.7fr_auto] lg:items-center">
              <div>
                <p className="text-sm font-semibold">{user.name}</p>
                <p className="text-xs text-ink-soft lg:hidden">{user.email}</p>
              </div>
              <p className="hidden text-sm text-ink-soft lg:block">{user.email}</p>
              <Badge tone={user.role === 'admin' ? 'info' : user.role === 'host' ? 'warning' : 'neutral'}>
                {user.role}
              </Badge>
              <Badge tone={user.isActive ? 'success' : 'error'}>
                {user.isActive ? 'Active' : 'Blocked'}
              </Badge>
              <div className="flex justify-start lg:justify-end">
                {user.role === 'admin' ? (
                  <span className="flex items-center gap-1 text-xs text-ink-soft"><ShieldCheck className="h-3.5 w-3.5" /> Protected</span>
                ) : (
                  <Button
                    type="button"
                    size="sm"
                    variant={user.isActive ? 'danger' : 'secondary'}
                    loading={changingId === user._id}
                    onClick={() => toggleUser(user)}
                  >
                    {user.isActive ? 'Block' : 'Unblock'}
                  </Button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
