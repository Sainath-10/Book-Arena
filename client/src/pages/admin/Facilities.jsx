import { useEffect, useState } from 'react';
import { Building2, Check, Eye, PauseCircle } from 'lucide-react';
import { adminApi } from '../../api/index.js';
import { useToast } from '../../context/ToastContext.jsx';
import Button from '../../components/ui/Button.jsx';
import ImageWithFallback from '../../components/ui/ImageWithFallback.jsx';
import Modal from '../../components/ui/Modal.jsx';
import { EmptyState, ErrorState, PageLoader, StatusBadge } from '../../components/ui/Feedback.jsx';
import { Textarea } from '../../components/ui/Form.jsx';
import {
  AMENITY_LABELS,
  DEFAULT_FACILITY_IMAGE,
  SPORT_LABELS,
} from '../../utils/constants.js';
import { formatMoney, getApiErrorMessage } from '../../utils/format.js';

const tabs = [
  { key: 'pending', label: 'Pending' },
  { key: 'approved', label: 'Live' },
  { key: 'rejected', label: 'Rejected' },
  { key: 'suspended', label: 'Suspended' },
];

export default function AdminFacilities() {
  const { toast } = useToast();
  const [status, setStatus] = useState('pending');
  const [facilities, setFacilities] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reviewTarget, setReviewTarget] = useState(null);
  const [reviewLoading, setReviewLoading] = useState(false);
  const [reason, setReason] = useState('');
  const [actionLoading, setActionLoading] = useState(false);

  async function loadFacilities() {
    setLoading(true);
    setError('');
    try {
      const response = await adminApi.listFacilities({ status, limit: 50 });
      setFacilities(response.data || []);
    } catch (requestError) {
      setError(requestError.message || 'Could not load facilities.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadFacilities();
  }, [status]);

  async function openReview(facility) {
    setReviewTarget(facility);
    setReason('');
    setReviewLoading(true);
    try {
      const response = await adminApi.getFacility(facility._id);
      setReviewTarget(response.data.facility);
    } catch (requestError) {
      toast(getApiErrorMessage(requestError), 'error');
    } finally {
      setReviewLoading(false);
    }
  }

  async function handleQuickApprove(facility) {
    setActionLoading(true);
    try {
      await adminApi.approveFacility(facility._id);
      toast('Facility approved and published.');
      await loadFacilities();
    } catch (requestError) {
      toast(getApiErrorMessage(requestError), 'error');
    } finally {
      setActionLoading(false);
    }
  }

  async function runAction(action) {
    if (!reviewTarget) return;
    setActionLoading(true);
    try {
      if (action === 'approve') {
        await adminApi.approveFacility(reviewTarget._id);
        toast('Facility approved and published.');
      } else if (action === 'reject') {
        await adminApi.rejectFacility(reviewTarget._id, reason);
        toast('Facility rejected with a reason.');
      } else if (action === 'suspend') {
        await adminApi.suspendFacility(reviewTarget._id, reason);
        toast('Facility suspended and removed from discovery.');
      }
      setReviewTarget(null);
      setReason('');
      await loadFacilities();
    } catch (requestError) {
      toast(getApiErrorMessage(requestError), 'error');
    } finally {
      setActionLoading(false);
    }
  }

  return (
    <div>
      <div>
        <p className="eyebrow">Admin console</p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight">Facility approvals</h1>
        <p className="mt-2 text-sm text-ink-soft">Review listings, approve supply and manage suspended venues.</p>
      </div>

      <div className="mt-6 flex gap-2 overflow-x-auto">
        {tabs.map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setStatus(tab.key)}
            className={`rounded-full px-4 py-2 text-sm font-semibold transition ${
              status === tab.key
                ? 'bg-ink text-canvas'
                : 'border border-line bg-surface text-ink-soft hover:border-ink/20 hover:text-ink'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div className="mt-6">
        {loading ? (
          <PageLoader label="Loading facilities…" />
        ) : error ? (
          <ErrorState message={error} onRetry={loadFacilities} />
        ) : facilities.length === 0 ? (
          <EmptyState
            icon={Building2}
            title="Nothing in this queue"
            description="Facilities will appear here when they match the selected status."
          />
        ) : (
          <div className="space-y-3">
            {facilities.map((facility) => (
              <div key={facility._id} className="card p-5">
                <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                  <div className="flex min-w-0 items-start gap-4">
                    <div className="h-20 w-24 shrink-0 overflow-hidden rounded-2xl bg-canvas">
                      <ImageWithFallback
                        src={facility.images?.[0]?.url}
                        fallbackSrc={DEFAULT_FACILITY_IMAGE}
                        alt={facility.name}
                        className="h-full w-full"
                      />
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-lg font-semibold">{facility.name}</h2>
                        <StatusBadge status={facility.status} kind="facility" />
                      </div>
                      <p className="mt-1 text-sm text-ink-soft">
                        {facility.host?.name || 'Host'} · {[facility.address?.area, facility.address?.city].filter(Boolean).join(', ')}
                      </p>
                      <div className="mt-2 flex flex-wrap gap-2">
                        {(facility.sports || []).map((sport) => (
                          <span key={sport} className="chip">{SPORT_LABELS[sport] || sport}</span>
                        ))}
                        {facility.startingPricePaise ? (
                          <span className="chip">From {formatMoney(facility.startingPricePaise)}</span>
                        ) : null}
                      </div>
                    </div>
                  </div>

                  <div className="flex shrink-0 flex-wrap gap-2">
                    <Button type="button" variant="secondary" size="sm" onClick={() => openReview(facility)}>
                      <Eye className="h-3.5 w-3.5" /> Review
                    </Button>
                    {['pending', 'rejected'].includes(facility.status) ? (
                      <Button type="button" size="sm" loading={actionLoading} onClick={() => handleQuickApprove(facility)}>
                        <Check className="h-3.5 w-3.5" /> Approve
                      </Button>
                    ) : null}
                    {facility.status === 'approved' ? (
                      <Button type="button" variant="danger" size="sm" onClick={() => { setReviewTarget(facility); setReason(''); }}>
                        <PauseCircle className="h-3.5 w-3.5" /> Suspend
                      </Button>
                    ) : null}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <Modal
        open={Boolean(reviewTarget)}
        onClose={() => !actionLoading && setReviewTarget(null)}
        title="Facility review"
        description={reviewTarget?.name}
        size="lg"
        footer={
          <>
            <button type="button" className="btn-secondary" onClick={() => setReviewTarget(null)} disabled={actionLoading}>Close</button>
            {['pending', 'rejected'].includes(reviewTarget?.status) ? (
              <>
                <Button type="button" variant="danger" loading={actionLoading} onClick={() => runAction('reject')} disabled={!reason.trim()}>
                  Reject
                </Button>
                <Button type="button" loading={actionLoading} onClick={() => runAction('approve')}>
                  <Check className="h-4 w-4" /> Approve
                </Button>
              </>
            ) : null}
            {reviewTarget?.status === 'approved' ? (
              <Button type="button" variant="danger" loading={actionLoading} onClick={() => runAction('suspend')} disabled={!reason.trim()}>
                Suspend
              </Button>
            ) : null}
          </>
        }
      >
        {reviewLoading ? (
          <PageLoader label="Loading facility review…" />
        ) : reviewTarget ? (
          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-xl bg-canvas p-3">
                <p className="text-xs text-ink-soft">Host</p>
                <p className="mt-1 text-sm font-semibold">{reviewTarget.host?.name || '—'}</p>
                <p className="text-xs text-ink-soft">{reviewTarget.host?.email || ''}</p>
              </div>
              <div className="rounded-xl bg-canvas p-3">
                <p className="text-xs text-ink-soft">Address</p>
                <p className="mt-1 text-sm font-semibold">
                  {[reviewTarget.address?.line1, reviewTarget.address?.area, reviewTarget.address?.city].filter(Boolean).join(', ') || '—'}
                </p>
              </div>
            </div>

            {reviewTarget.description ? (
              <p className="text-sm leading-6 text-ink-soft">{reviewTarget.description}</p>
            ) : null}

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-xl border border-line p-3">
                <p className="text-xs font-semibold text-ink-soft">Images</p>
                <p className="mt-1 text-sm">{reviewTarget.images?.length || 0} uploaded</p>
              </div>
              <div className="rounded-xl border border-line p-3">
                <p className="text-xs font-semibold text-ink-soft">Amenities</p>
                <p className="mt-1 text-sm">
                  {(reviewTarget.amenities || []).map((item) => AMENITY_LABELS[item] || item).join(', ') || 'None listed'}
                </p>
              </div>
            </div>

            {['pending', 'rejected', 'approved'].includes(reviewTarget.status) ? (
              <Textarea
                label="Decision reason"
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                rows={3}
                placeholder="Required for rejection or suspension."
              />
            ) : null}
          </div>
        ) : null}
      </Modal>
    </div>
  );
}
