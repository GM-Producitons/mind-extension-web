import {
  BIRTHDAY_REMINDER_HOUR,
  cairoClock,
  dueBirthday,
  reminderBody,
  reminderKey,
} from "../lib/birthday-reminders";
import {
  addPersonEntry,
  claimBirthdayReminder,
  createPerson,
  getPerson,
  listPeople,
  listPeopleWithBirthdays,
  releaseBirthdayReminder,
  setPersonLinks,
  updatePersonBirthday,
} from "../lib/people.repository";
import type { Gender, PersonEntryKind, PersonGraph } from "../types";

function graphFrom(people: Awaited<ReturnType<typeof listPeople>>): PersonGraph {
  const seen = new Set<string>();
  const links: PersonGraph["links"] = [];
  for (const person of people) {
    for (const other of person.linkedIds) {
      const key = [person._id, other].sort().join(":");
      if (seen.has(key)) continue;
      seen.add(key);
      links.push({ source: person._id, target: other });
    }
  }
  return {
    nodes: people.map((person) => ({ id: person._id, name: person.name })),
    links,
  };
}

export async function listPeopleService() {
  const people = await listPeople();
  return { success: true as const, data: { people, graph: graphFrom(people) } };
}

export async function getPersonService(id: string) {
  const person = await getPerson(id);
  if (!person) return { success: false as const, error: "Person not found" };
  const people = await listPeople();
  return { success: true as const, data: { person, people } };
}

export async function createPersonService(input: {
  name: string;
  gender: Gender;
  birthday: string | null;
}) {
  const name = input.name.trim();
  if (!name) return { success: false as const, error: "Name is required" };
  if (input.gender !== "male" && input.gender !== "female") {
    return { success: false as const, error: "Gender is required" };
  }
  const birthday = input.birthday ? new Date(input.birthday) : null;
  if (birthday && Number.isNaN(birthday.getTime())) {
    return { success: false as const, error: "Birthday is invalid" };
  }
  const person = await createPerson({
    name,
    gender: input.gender,
    birthday,
  });
  return { success: true as const, data: person };
}

export async function addPersonEntryService(
  id: string,
  kind: PersonEntryKind,
  text: string,
) {
  const value = text.trim();
  if (!value) return { success: false as const, error: "Write something first" };
  if (kind !== "like" && kind !== "hate" && kind !== "moment") {
    return { success: false as const, error: "Pick a type" };
  }
  const person = await addPersonEntry(id, kind, value);
  if (!person) return { success: false as const, error: "Person not found" };
  return { success: true as const, data: person };
}

export async function setPersonLinksService(id: string, linkedIds: string[]) {
  const person = await setPersonLinks(id, linkedIds);
  if (!person) return { success: false as const, error: "Person not found" };
  return { success: true as const, data: person };
}

export async function updatePersonBirthdayService(
  id: string,
  birthday: string | null,
) {
  const parsed = birthday ? new Date(birthday) : null;
  if (!parsed || Number.isNaN(parsed.getTime())) {
    return { success: false as const, error: "Birthday is invalid" };
  }
  const person = await updatePersonBirthday(id, parsed);
  if (!person) return { success: false as const, error: "Person not found" };
  return { success: true as const, data: person };
}

export interface ClaimedBirthdayReminder {
  personId: string;
  key: string;
  body: string;
}

export async function claimDueBirthdayReminders(
  now: Date,
): Promise<ClaimedBirthdayReminder[]> {
  const today = cairoClock(now);
  if (today.hour < BIRTHDAY_REMINDER_HOUR) return [];

  const people = await listPeopleWithBirthdays();
  const claimed: ClaimedBirthdayReminder[] = [];
  for (const person of people) {
    const due = dueBirthday(person.birthday, today);
    if (!due) continue;
    const key = reminderKey(due.year, due.kind);
    const took = await claimBirthdayReminder(person._id, key);
    if (!took) continue;
    claimed.push({
      personId: person._id,
      key,
      body: reminderBody(person.name, due.kind),
    });
  }
  return claimed;
}

export async function releaseBirthdayReminderService(
  personId: string,
  key: string,
) {
  await releaseBirthdayReminder(personId, key);
}
