/** Shared 7-day camping activity blueprint used by demo seed + SQL parity. */

export type CampingActivityBlueprint = {
  dayOffset: number;
  title: string;
  description: string;
  location: string;
  startHour: number;
  startMinute: number;
  endHour: number;
  endMinute: number;
  capacity: number;
};

export function campingWindow(from = new Date()) {
  const start = new Date(from);
  start.setDate(start.getDate() + 1);
  start.setHours(9, 0, 0, 0);
  const end = new Date(start);
  end.setDate(end.getDate() + 6);
  end.setHours(21, 0, 0, 0);
  return { start, end };
}

export function atCampDay(
  campStart: Date,
  dayOffset: number,
  hour: number,
  minute: number
) {
  const d = new Date(campStart);
  d.setDate(d.getDate() + dayOffset);
  d.setHours(hour, minute, 0, 0);
  return d;
}

export const CAMPING_EVENT = {
  code: 'TEST123',
  name: 'Mountain Trail Camping',
  description:
    'Seven days of camping: hikes, kayak, meals, campfires, and free time. Guests join with code TEST123.',
  password: undefined as string | undefined,
} as const;

export const CAMPING_ACTIVITIES: CampingActivityBlueprint[] = [
  // Day 0
  {
    dayOffset: 0,
    title: 'Camp check-in & welcome circle',
    description: 'Arrive, pitch tents, meet your cabin / tent group.',
    location: 'Main Lawn',
    startHour: 9,
    startMinute: 0,
    endHour: 10,
    endMinute: 30,
    capacity: 40,
  },
  {
    dayOffset: 0,
    title: 'Camp tour & safety brief',
    description: 'Walk the grounds: kitchens, docks, first-aid, quiet hours.',
    location: 'Camp Office',
    startHour: 11,
    startMinute: 30,
    endHour: 13,
    endMinute: 30,
    capacity: 30,
  },
  {
    dayOffset: 0,
    title: 'Opening campfire',
    description: 'Songs, marshmallows, and cabin cheers.',
    location: 'Fire Pit',
    startHour: 19,
    startMinute: 0,
    endHour: 21,
    endMinute: 0,
    capacity: 40,
  },
  // Day 1
  {
    dayOffset: 1,
    title: 'Sunrise yoga',
    description: 'Gentle stretch session overlooking the lake.',
    location: 'Lake Deck',
    startHour: 9,
    startMinute: 0,
    endHour: 10,
    endMinute: 30,
    capacity: 40,
  },
  {
    dayOffset: 1,
    title: 'Kayak adventure',
    description: 'Guided paddle around the cove — life jackets provided.',
    location: 'Boat Dock',
    startHour: 11,
    startMinute: 30,
    endHour: 13,
    endMinute: 30,
    capacity: 12,
  },
  {
    dayOffset: 1,
    title: 'Stargazing',
    description: 'Blankets on the field — phones on airplane mode.',
    location: 'Fire Pit',
    startHour: 19,
    startMinute: 0,
    endHour: 21,
    endMinute: 0,
    capacity: 40,
  },
  // Day 2
  {
    dayOffset: 2,
    title: 'Trail breakfast hike',
    description: 'Short hike with hot cocoa at the lookout.',
    location: 'North Trailhead',
    startHour: 9,
    startMinute: 0,
    endHour: 10,
    endMinute: 30,
    capacity: 40,
  },
  {
    dayOffset: 2,
    title: 'Swim & free lake time',
    description: 'Lifeguarded swim slot; bring towel and sunscreen.',
    location: 'Swim Beach',
    startHour: 11,
    startMinute: 30,
    endHour: 13,
    endMinute: 30,
    capacity: 30,
  },
  {
    dayOffset: 2,
    title: 'Campfire stories',
    description: 'Story circle and hot chocolate.',
    location: 'Fire Pit',
    startHour: 19,
    startMinute: 0,
    endHour: 21,
    endMinute: 0,
    capacity: 40,
  },
  // Day 3
  {
    dayOffset: 3,
    title: 'Orienteering workshop',
    description: 'Map reading and compass basics in the woods.',
    location: 'Forest Clearing',
    startHour: 9,
    startMinute: 0,
    endHour: 10,
    endMinute: 30,
    capacity: 40,
  },
  {
    dayOffset: 3,
    title: 'Craft workshop',
    description: 'Make a camp token / bracelet to take home.',
    location: 'Craft Barn',
    startHour: 11,
    startMinute: 30,
    endHour: 13,
    endMinute: 30,
    capacity: 30,
  },
  {
    dayOffset: 3,
    title: 'Talent night',
    description: 'Optional acts under 3 minutes. Cheer loudly.',
    location: 'Fire Pit',
    startHour: 19,
    startMinute: 0,
    endHour: 21,
    endMinute: 0,
    capacity: 40,
  },
  // Day 4
  {
    dayOffset: 4,
    title: 'Birdwatching walk',
    description: 'Quiet morning walk with binoculars.',
    location: 'Wetland Path',
    startHour: 9,
    startMinute: 0,
    endHour: 10,
    endMinute: 30,
    capacity: 40,
  },
  {
    dayOffset: 4,
    title: 'Mountain bike loop',
    description: 'Easy dirt loop with helmets (limited bikes).',
    location: 'Bike Shed',
    startHour: 11,
    startMinute: 30,
    endHour: 13,
    endMinute: 30,
    capacity: 12,
  },
  {
    dayOffset: 4,
    title: 'Night hike (lanterns)',
    description: 'Short guided walk after dark (bring a light).',
    location: 'West Trail',
    startHour: 19,
    startMinute: 0,
    endHour: 21,
    endMinute: 0,
    capacity: 40,
  },
  // Day 5
  {
    dayOffset: 5,
    title: 'Team challenge course',
    description: 'Friendly outdoor games and relays.',
    location: 'Sports Field',
    startHour: 9,
    startMinute: 0,
    endHour: 10,
    endMinute: 30,
    capacity: 40,
  },
  {
    dayOffset: 5,
    title: 'Photo scavenger hunt',
    description: 'Find the listed camp landmarks in small teams.',
    location: 'Whole Camp',
    startHour: 11,
    startMinute: 30,
    endHour: 13,
    endMinute: 30,
    capacity: 30,
  },
  {
    dayOffset: 5,
    title: 'Closing campfire & awards',
    description: 'Certificates, thank-yous, last songs.',
    location: 'Fire Pit',
    startHour: 19,
    startMinute: 0,
    endHour: 21,
    endMinute: 0,
    capacity: 40,
  },
  // Day 6
  {
    dayOffset: 6,
    title: 'Pack-up briefing',
    description: 'How to leave camp clean — roles for departure day.',
    location: 'Dining Hall',
    startHour: 9,
    startMinute: 0,
    endHour: 10,
    endMinute: 30,
    capacity: 40,
  },
  {
    dayOffset: 6,
    title: 'Farewell picnic prep',
    description: 'Help set tables and pack shared gear.',
    location: 'Picnic Grove',
    startHour: 11,
    startMinute: 30,
    endHour: 13,
    endMinute: 30,
    capacity: 30,
  },
  {
    dayOffset: 6,
    title: 'Quiet wind-down',
    description: 'Early night before departure morning.',
    location: 'Cabin Porches',
    startHour: 19,
    startMinute: 0,
    endHour: 21,
    endMinute: 0,
    capacity: 40,
  },
];
