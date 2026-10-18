export type WakeCheckin = {
  recordedAt: string;
  deadlineTime: string;
  isLate: boolean;
};

export type WeekWakeCheckin = Omit<WakeCheckin, "recordedAt"> & {
  recordedAt: string | null;
};

export type StudyCheckin = {
  imageUrl: string;
  submittedAt: string;
  updatedAt: string;
  version: number;
};

export type WeekStudyCheckin = Omit<StudyCheckin, "imageUrl"> & {
  imageUrl: string | null;
};

export type WeekDay = {
  date: string;
  isParticipating: boolean;
  wakeDeadline: string;
  wakeCheckin: WeekWakeCheckin | null;
  studyCheckin: WeekStudyCheckin | null;
};

export type WeekMember = {
  id: string;
  name: string;
  displayOrder: number;
  joinedOn: string;
  days: WeekDay[];
};

export type Member = Pick<WeekMember, "id" | "name" | "displayOrder" | "joinedOn">;

export type MembersResponse = {
  date: string;
  serverNow: string;
  members: Member[];
};

export type WeekResponse = {
  startDate: string;
  endDate: string;
  serverNow: string;
  successTarget: number;
  members: WeekMember[];
};

export type TodayMember = {
  id: string;
  name: string;
  wakeDeadline: string;
  nextWakeDeadline: string | null;
  effectiveFrom: string | null;
  canChangeWakeDeadline: boolean;
  changedThisMonth: boolean;
};

export type TodayResponse = {
  date: string;
  serverNow: string;
  member: TodayMember;
  wakeCheckin: WakeCheckin | null;
  studyCheckin: StudyCheckin | null;
};

export type DeadlineResponse = {
  date: string;
  serverNow: string;
  deadline: {
    currentTime: string;
    nextTime: string | null;
    effectiveFrom: string | null;
    canChange: boolean;
    changedThisMonth: boolean;
  };
};
