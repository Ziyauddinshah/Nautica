/** @file Private owner undertaking submission and admin scan/manual-review workspace. */
import { useEffect, useState } from 'react';
import {
  assuranceFields,
  assuranceDeclaration,
  completedAssurance,
  assuranceEditable,
  assuranceRequired,
} from '../domain/suspension-assurance.js';
import { readUpload } from '../lib/upload.js';
import { useI18n } from '../i18n/I18nProvider.jsx';
import ScanStatus from './ScanStatus.jsx';
export default function SuspensionAssurance({ boat, admin, busy, base, onAction }) {
  const { t } = useI18n();
  const assurance = boat.suspension?.assurance;
  const [answers, setAnswers] = useState({}),
    [details, setDetails] = useState(''),
    [signed, setSigned] = useState(null),
    [supporting, setSupporting] = useState(null),
    [declaration, setDeclaration] = useState(false),
    [notes, setNotes] = useState(''),
    [verified, setVerified] = useState(false),
    [error, setError] = useState('');
  useEffect(() => {
    setAnswers(assurance?.answers || {});
    setDetails(assurance?.details || '');
    setNotes('');
    setVerified(false);
    setDeclaration(false);
    setSigned(null);
    setSupporting(null);
    setError('');
  }, [boat.suspension?.id, assurance?.id, assurance?.review.status]);
  if (!assuranceRequired(boat) && !assurance) return null;
  async function submit(event) {
    event.preventDefault();
    setError('');
    try {
      if (!signed || signed.size + (supporting?.size || 0) > 5 * 1024 * 1024)
        throw new Error('Choose a signed undertaking. Assurance uploads must total at most 5 MB.');
      const signedDocument = { mime: signed.type, data: await readUpload(signed) };
      const supportingDocument = supporting
        ? { mime: supporting.type, data: await readUpload(supporting) }
        : undefined;
      await onAction('assurance', {
        answers,
        details,
        declaration,
        signedDocument,
        ...(supportingDocument ? { supportingDocument } : {}),
      });
    } catch (e) {
      setError(e.message);
    }
  }
  return (
    <section
      className="aftercare-panel"
      id="suspension-assurance"
      aria-label={t('Suspension assurance')}
    >
      <h3>{t('Suspension assurance and signed undertaking')}</h3>
      <p>
        {t(
          'Include the boat ID, suspension reason, corrective actions, date, owner name and signature in the signed undertaking.',
        )}
      </p>
      <p>
        {t('Boat ID')}: {boat.id}
      </p>
      <p>
        {t('Suspension reason')}:{' '}
        {boat.suspension?.reason ||
          boat.review?.suspensionReason ||
          t('Contact an admin for the suspension details.')}
      </p>
      <p>
        {t(
          'The boat remains suspended while the undertaking, corrective evidence and renewed certificates are reviewed. Assurance approval does not reactivate the boat.',
        )}
      </p>
      {assurance && (
        <>
          <p>
            {t('Assurance status')}: <strong>{t(assurance.review.status)}</strong>
          </p>
          <dl>
            {assuranceFields.map((field) => (
              <div key={field.id}>
                <dt>{t(field.label)}</dt>
                <dd>
                  {t(
                    field.options.find(([value]) => value === assurance.answers[field.id])?.[1] ||
                      'Not recorded',
                  )}
                </dd>
              </div>
            ))}
          </dl>
          <p>{assurance.details}</p>
          {assurance.review.notes && (
            <p>
              {t('Review notes')}: {assurance.review.notes}
            </p>
          )}
          {assurance.files.map((file) => (
            <div key={file.id} className="account-booking">
              <strong>
                {t(
                  file.category === 'suspension_undertaking'
                    ? 'Signed undertaking'
                    : 'Supporting evidence',
                )}
              </strong>{' '}
              · <ScanStatus status={file.scanStatus} />
              {file.scanStatus === 'clean' ? (
                <a className="outline" href={base + '/' + boat.id + '/assurance-file/' + file.id}>
                  {t('Open assurance document for manual review')}
                </a>
              ) : (
                <p>
                  {t(
                    'File access is pending its safety check. Document details can be reviewed now.',
                  )}
                </p>
              )}
              {admin && assuranceEditable(boat) && (
                <button
                  disabled={busy}
                  onClick={() => onAction('assurance-scan', { documentId: file.id })}
                >
                  {t('Scan assurance document')}
                </button>
              )}
            </div>
          ))}
        </>
      )}
      {!admin && assuranceEditable(boat) && (
        <form onSubmit={submit}>
          <h4>{t('Submit owner assurance')}</h4>
          <p>
            {t(
              'Select all five answers, enter at least 30 characters of details, upload the signed document and accept the declaration.',
            )}
          </p>
          {assurance && (
            <p>
              {t(
                'A new submission replaces the current assurance and requires a fresh admin review.',
              )}
            </p>
          )}
          {assuranceFields.map((field) => (
            <label className="field" key={field.id}>
              {t(field.label)}
              <select
                required
                disabled={busy}
                value={answers[field.id] || ''}
                onChange={(e) => setAnswers((old) => ({ ...old, [field.id]: e.target.value }))}
              >
                <option value="" disabled>
                  {t('Choose an option')}
                </option>
                {field.options.map(([value, label]) => (
                  <option value={value} key={value}>
                    {t(label)}
                  </option>
                ))}
              </select>
            </label>
          ))}
          {answers.completion && !completedAssurance(answers.completion) && (
            <p>
              {t('Complete the corrective action before submitting an assurance for reactivation.')}
            </p>
          )}
          <label className="field">
            {t('Corrective action details and prevention plan')}
            <textarea
              required
              minLength={30}
              maxLength={3000}
              disabled={busy}
              value={details}
              onChange={(e) => setDetails(e.target.value)}
            />
          </label>
          <p>
            {t(
              'Describe what was corrected, the completion date, who checked it and how recurrence will be prevented. Do not include Aadhaar numbers or payment credentials.',
            )}
          </p>
          <label className="field">
            {t('Upload signed undertaking (required)')}
            <input
              key={'signed:' + (assurance?.id || 'new')}
              type="file"
              accept="application/pdf,image/png,image/jpeg"
              required
              disabled={busy}
              onChange={(e) => setSigned(e.target.files?.[0] || null)}
            />
          </label>
          <label className="field">
            {t('Upload supporting evidence (optional)')}
            <input
              key={'supporting:' + (assurance?.id || 'new')}
              type="file"
              accept="application/pdf,image/png,image/jpeg"
              disabled={busy}
              onChange={(e) => setSupporting(e.target.files?.[0] || null)}
            />
          </label>
          <p>
            {t(
              'PDF, PNG or JPEG only. Combined upload limit: 5 MB. Upload renewed certificates separately in the boat documents section.',
            )}
          </p>
          <label className="policy-consent">
            <input
              type="checkbox"
              required
              disabled={busy}
              checked={declaration}
              onChange={(e) => setDeclaration(e.target.checked)}
            />
            {t(assuranceDeclaration)}
          </label>
          <button
            className="primary"
            disabled={
              busy ||
              !signed ||
              !declaration ||
              details.trim().length < 30 ||
              !assuranceFields.every((field) => answers[field.id]) ||
              !completedAssurance(answers.completion)
            }
          >
            {t('Submit signed assurance for admin review')}
          </button>
        </form>
      )}
      {admin && assuranceEditable(boat) && assurance?.review.status === 'pending' && (
        <div>
          <p>
            {t(
              'Scan every assurance file clean, enter at least 10 characters of review notes and confirm manual review to enable approval.',
            )}
          </p>
          <label className="field">
            {t('Assurance review notes')}
            <textarea
              value={notes}
              maxLength={2000}
              disabled={busy}
              onChange={(e) => setNotes(e.target.value)}
            />
          </label>
          <label className="policy-consent">
            <input
              type="checkbox"
              checked={verified}
              disabled={busy}
              onChange={(e) => setVerified(e.target.checked)}
            />
            {t(
              'I reviewed the signed undertaking, corrective evidence and the resolution of the suspension issue.',
            )}
          </label>
          <button
            className="primary"
            disabled={
              busy ||
              !verified ||
              notes.trim().length < 10 ||
              assurance.files.some((file) => file.scanStatus !== 'clean')
            }
            onClick={() => onAction('assurance-review', { action: 'approve', notes, verified })}
          >
            {t('Approve assurance only')}
          </button>
          <button
            className="outline"
            disabled={busy || notes.trim().length < 10}
            onClick={() => onAction('assurance-review', { action: 'reject', notes })}
          >
            {t('Reject assurance with reason')}
          </button>
        </div>
      )}
      {admin && !assurance && (
        <p>
          {t('The owner must submit a signed undertaking for this suspension before reactivation.')}
        </p>
      )}
      {error && (
        <p role="alert" className="error">
          {t(error)}
        </p>
      )}
    </section>
  );
}
