import { Redirect } from 'expo-router';

import { useEventId } from '@/lib/useEventId';

/** Old link: the people list now lives on the roster page. */
export default function PeopleRedirect() {
  const eventId = useEventId();
  return <Redirect href={`/event/${eventId}/roster`} />;
}
