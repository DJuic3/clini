-- Align child-health guidance to children up to 5 years old.
UPDATE protocol_documents
SET
  title = 'IMNCI Under-5 Child Danger Signs',
  category = 'child_under_5',
  content_text = 'Under-5 child danger signs: unable to drink/breastfeed, vomits everything, convulsions, lethargy/unconscious, chest indrawing, fast breathing, diarrhoea with dehydration signs, fever with danger signs. Action: urgent referral.'
WHERE title IN ('IMNCI Child Danger Signs', 'IMNCI Under-5 Child Danger Signs')
   OR category IN ('child', 'child_under_5');
