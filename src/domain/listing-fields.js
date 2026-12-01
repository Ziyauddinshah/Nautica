/** @file Owner-editable public presentation fields; legal identity, fares and capacity are excluded. */
export const listingTextFields = [
  'description',
  'boardingInstructions',
  'accessibilityNotes',
  'safetyNotes',
  'descriptionHi',
  'boardingInstructionsHi',
  'accessibilityNotesHi',
  'safetyNotesHi',
];
export const listingFields = [...listingTextFields, 'amenities'];
