/** @file Private admin queue includes initial approvals and staged maintenance submissions. */
export const fleetReviewFilter = () => ({
  $or: [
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
