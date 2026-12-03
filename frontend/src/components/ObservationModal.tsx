import React, { useState } from 'react';
import { X, CheckCircle2 } from 'lucide-react';
import { api } from '../services/api';
import { ServiceDetail } from '../types';

interface ObservationModalProps {
  officeId: string;
  services: ServiceDetail[];
  defaultServiceId?: string;
  onClose: () => void;
  onSubmitted: () => void;
}

export const ObservationModal: React.FC<ObservationModalProps> = ({
  officeId,
  services,
  defaultServiceId,
  onClose,
  onSubmitted,
}) => {
  const [tab, setTab] = useState<'observation' | 'feedback'>('observation');
  const [serviceId, setServiceId] = useState(defaultServiceId || services[0]?._id || '');
  const [crowdLevel, setCrowdLevel] = useState<'LOW' | 'MODERATE' | 'HIGH'>('MODERATE');
  const [observedWaitMinutes, setObservedWaitMinutes] = useState('');
  const [note, setNote] = useState('');
  const [rating, setRating] = useState(5);
  const [accuracy, setAccuracy] = useState<'ACCURATE' | 'SLIGHTLY_OFF' | 'INACCURATE'>('ACCURATE');
  const [comment, setComment] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError('');
    try {
      if (tab === 'observation') {
        const res = await api.post('/queues/observations', {
          officeId,
          serviceId,
          crowdLevel,
          observedWaitMinutes: observedWaitMinutes ? Number(observedWaitMinutes) : undefined,
          note,
        });
        setSuccessMsg(res.data.message);
      } else {
        const res = await api.post('/queues/feedback', {
          officeId,
          serviceId: serviceId || undefined,
          rating,
          accuracy,
          comment,
        });
        setSuccessMsg(res.data.message);
      }
      onSubmitted();
      setTimeout(() => onClose(), 1200);
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Submission failed. Please try again.';
      setError(msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
      <div className="bg-white rounded-lg border border-slate-200 shadow-lg w-full max-w-md overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h3 className="font-semibold text-base text-slate-900">
              Crowd Observation & Feedback
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Refines confidence scores without overriding official staff counts.
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-md hover:bg-slate-100 text-slate-500 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex border-b border-slate-200 bg-slate-50">
          <button
            type="button"
            onClick={() => setTab('observation')}
            className={`flex-1 py-2.5 text-xs font-semibold cursor-pointer ${
              tab === 'observation'
                ? 'bg-white text-teal-700 border-b-2 border-teal-600'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Crowd Observation
          </button>
          <button
            type="button"
            onClick={() => setTab('feedback')}
            className={`flex-1 py-2.5 text-xs font-semibold cursor-pointer ${
              tab === 'feedback'
                ? 'bg-white text-teal-700 border-b-2 border-teal-600'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Accuracy Feedback
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          {successMsg ? (
            <div className="p-3 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-800 flex items-center gap-2 text-sm font-medium">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              {successMsg}
            </div>
          ) : (
            <>
              {error && (
                <div className="p-3 rounded-md bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium">
                  {error}
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Service Queue
                </label>
                <select
                  value={serviceId}
                  onChange={(e) => setServiceId(e.target.value)}
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-teal-600"
                >
                  {services.map((s) => (
                    <option key={s._id} value={s._id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>

              {tab === 'observation' ? (
                <>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1.5">
                      Perceived Crowd Level
                    </label>
                    <div className="grid grid-cols-3 gap-2">
                      {(['LOW', 'MODERATE', 'HIGH'] as const).map((lvl) => (
                        <button
                          key={lvl}
                          type="button"
                          onClick={() => setCrowdLevel(lvl)}
                          className={`py-2 rounded-md text-xs font-semibold border transition-colors cursor-pointer ${
                            crowdLevel === lvl
                              ? lvl === 'LOW'
                                ? 'bg-emerald-700 text-white border-emerald-700'
                                : lvl === 'MODERATE'
                                  ? 'bg-amber-700 text-white border-amber-700'
                                  : 'bg-rose-700 text-white border-rose-700'
                              : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                          }`}
                        >
                          {lvl === 'LOW' ? 'Light' : lvl === 'MODERATE' ? 'Moderate' : 'Heavy'}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Observed Wait (optional, mins)
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={300}
                      value={observedWaitMinutes}
                      onChange={(e) => setObservedWaitMinutes(e.target.value)}
                      placeholder="e.g. 25"
                      className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-teal-600"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Note (optional)
                    </label>
                    <input
                      type="text"
                      maxLength={200}
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                      placeholder="e.g. Teller 1 & 2 moving steadily"
                      className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-teal-600"
                    />
                  </div>
                </>
              ) : (
                <>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Estimate Accuracy
                    </label>
                    <select
                      value={accuracy}
                      onChange={(e) =>
                        setAccuracy(e.target.value as 'ACCURATE' | 'SLIGHTLY_OFF' | 'INACCURATE')
                      }
                      className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-teal-600"
                    >
                      <option value="ACCURATE">Accurate (within range)</option>
                      <option value="SLIGHTLY_OFF">Slightly Off (5–15 mins)</option>
                      <option value="INACCURATE">Inaccurate (&gt; 15 mins off)</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Rating (1–5)
                    </label>
                    <div className="grid grid-cols-5 gap-1.5">
                      {[1, 2, 3, 4, 5].map((num) => (
                        <button
                          key={num}
                          type="button"
                          onClick={() => setRating(num)}
                          className={`py-2 rounded-md text-xs font-semibold border cursor-pointer ${
                            rating === num
                              ? 'bg-teal-700 text-white border-teal-700'
                              : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                          }`}
                        >
                          {num} / 5
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Comment (optional)
                    </label>
                    <textarea
                      rows={2}
                      value={comment}
                      onChange={(e) => setComment(e.target.value)}
                      placeholder="Share how your branch visit went..."
                      className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-teal-600"
                    />
                  </div>
                </>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-2 rounded-md bg-teal-700 hover:bg-teal-600 text-white font-medium text-sm transition-colors disabled:opacity-60 cursor-pointer"
              >
                {submitting ? 'Submitting...' : 'Submit Report'}
              </button>
            </>
          )}
        </form>
      </div>
    </div>
  );
};
