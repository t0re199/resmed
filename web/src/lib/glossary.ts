/** Plain-language explanations shown behind the "?" buttons. */
export const GLOSSARY = {
  ahi:
    'AHI (apnea–hypopnea index) is the number of breathing pauses (apneas) and shallow-breathing episodes (hypopneas) per hour of mask use. With the machine working well it is usually under 5. 5–15 is mild, 15–30 moderate, 30 or more severe.',
  obstructive:
    'Obstructive apnea: the airway in the throat closes and breathing stops for 10 seconds or more, even though the body keeps trying to breathe. CPAP pressure is meant to prevent these.',
  central:
    'Central apnea: breathing stops for 10 seconds or more because the brain briefly does not send the signal to breathe. The airway is open. A few are normal, especially when falling asleep or after waking.',
  hypopnea:
    'Hypopnea: breathing becomes much shallower (not fully stopped) for 10 seconds or more.',
  unclassified:
    'Unclassified apnea: a pause the machine could not classify as obstructive or central (often because of a leak or movement).',
  leak:
    'Leak is air escaping around the mask or through the mouth beyond the normal vent, in litres per minute. ResMed considers more than 24 L/min a "large leak": it can mean the mask fit needs adjusting. The 95th percentile is the level leak stayed below for 95% of the night.',
  usage: 'Usage is the time the mask was on and the machine was delivering therapy.',
  compliance:
    'Share of nights in the period with at least 4 hours of use — the usual target for CPAP to be effective (many insurers require 70% of nights).',
  sleepEstimate:
    'Sleep and wake are estimated from breathing patterns recorded by the machine. The machine has no brain-wave (EEG) sensor, so these are estimates, not measurements.',
  awakenings:
    'Awakenings are estimated wake periods of 3 minutes or more (mask on or off) after first falling asleep.',
  maskOff: 'Mask off: time during the night between two mask-on periods (for example a bathroom break).',
  sleepEfficiency: 'Sleep efficiency: estimated sleep time divided by total time from first mask-on to last mask-off.',
  pressure: 'Pressure the machine delivered, in cmH₂O. AutoSet raises it when it detects breathing problems.',
  flowLimitation: 'Flow limitation (0 to 1) shows how much the airway was partially narrowed while breathing in. Near 0 is good.',
  snore: 'Snore index from vibrations detected in the airflow (arbitrary units). 0 means no snoring detected.',
  deviceAhi: 'The AHI the machine itself reported for this day. It may differ slightly from the value computed here.',
} as const;

export type GlossaryKey = keyof typeof GLOSSARY;

export const DISCLAIMER =
  'Sleep and wake times are estimated from breathing data — the machine does not measure brain activity. This page is for information only and is not medical advice; discuss results with the doctor.';
