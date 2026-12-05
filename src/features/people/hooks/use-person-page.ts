"use client";

import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import {
  getPersonAction,
  setPersonLinksAction,
  updatePersonBirthdayAction,
} from "../actions/people.actions";
import type { Person } from "../types";

export function usePersonPage(id: string) {
  const [person, setPerson] = useState<Person | null>(null);
  const [people, setPeople] = useState<Person[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    const result = await getPersonAction(id);
    if (!result.success) {
      setError("error" in result ? result.error : "Could not load person");
      return;
    }
    setError(null);
    setPerson(result.data.person);
    setPeople(result.data.people);
  }, [id]);

  useEffect(() => {
    let cancelled = false;
    setIsLoading(true);
    void getPersonAction(id).then((result) => {
      if (cancelled) return;
      if (!result.success) {
        setError("error" in result ? result.error : "Could not load person");
        setIsLoading(false);
        return;
      }
      setPerson(result.data.person);
      setPeople(result.data.people);
      setIsLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [id]);

  useEffect(() => {
    const onChange = () => void reload();
    window.addEventListener("people-changed", onChange);
    return () => window.removeEventListener("people-changed", onChange);
  }, [reload]);

  const writeLinks = async (linkedIds: string[]) => {
    const result = await setPersonLinksAction(id, linkedIds);
    if (!result.success) {
      toast.error("error" in result ? result.error : "Could not update links");
      return false;
    }
    setPerson(result.data);
    return true;
  };

  const linkPerson = async (otherId: string) => {
    if (!person || person.linkedIds.includes(otherId)) return false;
    return writeLinks([...person.linkedIds, otherId]);
  };

  const unlinkPerson = async (otherId: string) => {
    if (!person) return false;
    return writeLinks(person.linkedIds.filter((linkId) => linkId !== otherId));
  };

  const setBirthday = async (value: string) => {
    const parsed = value.trim() ? new Date(value) : null;
    if (!parsed || Number.isNaN(parsed.getTime())) {
      toast.error("Birthday is invalid");
      return;
    }
    const result = await updatePersonBirthdayAction(id, parsed.toISOString());
    if (!result.success) {
      toast.error("error" in result ? result.error : "Could not save birthday");
      return;
    }
    setPerson(result.data);
    toast.success("Birthday saved");
  };

  return { person, people, isLoading, error, linkPerson, unlinkPerson, setBirthday };
}
