// The Saturday evening parking story, in one place. Level names appear ONLY here: when the client confirms a
// third basement, change `full` and `free` and every text, sign and evidence row follows.
//
// ASSUMPTIONS: which entry is "Entry 2", 24 cars of queue space before the road, seven cars a minute in the evening
// wave, and five cars a minute when an attendant lifts the barrier by hand.

export const PARKING_STORY = {
  gateId: 'GATE-P-BASE', entry: 'Entry 2', barrierId: 'BAR-P-BASE', road: 'Whitefield Main Road',
  /** The level the sign keeps sending cars to. */ full: { zoneId: 'PK-B2', name: 'B2' },
  /** Where the free bays are: every zone behind this gate. */ free: { gateId: 'GATE-P-DECK', name: 'the multi-level car park', sign: 'multi-level car park decks' },
  laneHolds: 24, arrivalsPerMin: 7, handLiftPerMin: 5,
  /** Saturdays from this hour the sign names one level on a fixed schedule; nobody updates it when that level fills. */
  signWeekday: 6, signFromHour: 17,
  weekday: 6, startHour: 18 + 29 / 60,
  /** Minutes after the barrier fault at which the simulated operators finish each step: 18:43, 18:44, 18:46, 18:50, 18:58. */
  stepMinutes: [14, 15, 17, 21, 29],
}
