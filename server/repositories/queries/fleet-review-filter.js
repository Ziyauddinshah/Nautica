/** @file Private admin queue includes initial approvals and staged maintenance submissions. */
export const fleetReviewFilter = () => ({
  $or: [
    {
      status: { $in: ['draft', 'rejected', 'suspended'] },
      'suspension.assurance.review.status': 'pending',
    },
    { status: 'pending' },
    {
      status: { $in: ['approved', 'suspended'] },
      $or: [
        { pendingListing: { $type: 'object' } },
        { pendingDocuments: { $type: 'object', $ne: {} } },
      ],
    },
  ],
});
