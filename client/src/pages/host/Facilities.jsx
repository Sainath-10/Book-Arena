import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Building2, Edit, Eye, Plus, Send } from 'lucide-react';
import { hostApi } from '../../api/index.js';
import { useToast } from '../../context/ToastContext.jsx';
import BackButton from '../../components/ui/BackButton.jsx';
import Button from '../../components/ui/Button.jsx';
import { EmptyState, ErrorState, PageLoader, StatusBadge } from '../../components/ui/Feedback.jsx';
import { DEFAULT_FACILITY_IMAGE, SPORT_LABELS } from '../../utils/constants.js';
import { formatMoney, getApiErrorMessage } from '../../utils/format.js';

export default function HostFacilities() {
  const { toast } = useToast();
  const [facilities, setFacilities] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [submittingId, setSubmittingId] = useState(null);

  async function loadFacilities() {
    setLoading(true);
    setError('');
    try {
      const response = await hostApi.listFacilities();
      setFacilities(response.data || []);
    } catch (requestError) {
      setError(requestError.message || 'Could not load your facilities.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadFacilities();
  }, []);

  async function handleSubmit(id) {
    setSubmittingId(id);
    try {
      await hostApi.submitFacility(id);
      toast('Facility resubmitted for admin review.');
      await loadFacilities();
    } catch (requestError) {
      toast(getApiErrorMessage(requestError), 'error');
    } finally {
      setSubmittingId(null);
    }
  }

  if (loading) return <PageLoader label="Loading your facilities…" />;
  if (error) return <ErrorState message={error} onRetry={loadFacilities} />;

  return (
    <div>
      <BackButton fallback="/host" label="Back" />
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="eyebrow">Host console</p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight">Facilities</h1>
          <p className="mt-2 text-sm text-ink-soft">
            Create a listing and publish it for admin review. Courts can be added now or later.
          </p>
        </div>
        <Link to="/host/facilities/new" className="btn-primary">
          <Plus className="h-4 w-4" /> New facility
        </Link>
      </div>

      {facilities.length === 0 ? (
        <div className="mt-6">
          <EmptyState
            icon={Building2}
            title="No facilities yet"
            description="Create your first facility. You can add courts in the same form or add them later."
            action={
              <Link to="/host/facilities/new" className="btn-primary">
                Create a facility
              </Link>
            }
          />
        </div>
      ) : (
        <div className="mt-6 space-y-4">
          {facilities.map((facility) => (
            <div key={facility._id} className="card overflow-hidden">
              <div className="flex flex-col gap-4 p-5 sm:flex-row sm:items-start">
                <div className="h-28 w-full shrink-0 overflow-hidden rounded-2xl bg-canvas sm:w-40">
                  {facility.images?.[0]?.url ? (
                    <img
                      src={facility.images[0].url || DEFAULT_FACILITY_IMAGE}
                      alt={facility.name}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full items-center justify-center text-ink-soft">
                      <Building2 className="h-6 w-6" />
                    </div>
                  )}
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-lg font-semibold">{facility.name}</h2>
                    <StatusBadge status={facility.status} kind="facility" />
                  </div>
                  <p className="mt-1 text-sm text-ink-soft">
                    {[facility.address?.area, facility.address?.city]
                      .filter(Boolean)
                      .join(', ') || 'Location not set'}
                  </p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {(facility.sports || []).map((sport) => (
                      <span key={sport} className="chip">
                        {SPORT_LABELS[sport] || sport}
                      </span>
                    ))}
                    <span className="chip">
                      {facility.courtCount} {facility.courtCount === 1 ? 'court' : 'courts'}
                    </span>
                    {facility.startingPricePaise ? (
                      <span className="chip">From {formatMoney(facility.startingPricePaise)}</span>
                    ) : null}
                  </div>
                  {facility.rejectionReason ? (
                    <div className="mt-3 rounded-xl border border-error/15 bg-error/5 px-3 py-2 text-xs text-error">
                      {facility.rejectionReason}
                    </div>
                  ) : null}
                </div>

                <div className="flex flex-wrap gap-2 sm:flex-col sm:items-stretch">
                  <Link
                    to={`/host/facilities/${facility._id}`}
                    className="btn-secondary px-3 py-2 text-xs"
                  >
                    <Edit className="h-3.5 w-3.5" /> Edit
                  </Link>
                  <Link
                    to={`/host/facilities/${facility._id}/courts`}
                    className="btn-secondary px-3 py-2 text-xs"
                  >
                    Courts <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                  {facility.status === 'rejected' ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="accent"
                      loading={submittingId === facility._id}
                      onClick={() => handleSubmit(facility._id)}
                    >
                      <Send className="h-3.5 w-3.5" /> Resubmit
                    </Button>
                  ) : null}
                  {facility.status === 'approved' ? (
                    <Link
                      to={`/facilities/${facility.slug}`}
                      className="btn-ghost px-3 py-2 text-xs"
                    >
                      <Eye className="h-3.5 w-3.5" /> View live
                    </Link>
                  ) : null}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
