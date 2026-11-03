/**
 * The band's model: the three things it shows, and the four states the round
 * draws them in. The chartered tasks are the inline-views release from
 * Simon's screenshot of 2026-11-03, so the states read like a real release.
 */

export type TaskStatus = 'pending' | 'triaged' | 'building' | 'verifying' | 'done' | 'blocked';

export interface CharterTask {
	id: string;
	status: TaskStatus;
}

/** The three stages a chartered release closes through, in order (D-248). */
export type Stage = 'build' | 'report' | 'accept';

export type NextStepKind = 'blocked' | 'running' | 'to-start' | 'report' | 'accept';

export interface NextStep {
	kind: NextStepKind;
	/** The short phrase the band shows. The pane keeps the ledger's sentence. */
	phrase: string;
	stage: Stage;
	/** Whether the step waits on Simon rather than on a session. */
	needsSimon: boolean;
}

export interface BandState {
	key: string;
	label: string;
	slug: string;
	tasks: CharterTask[];
	reportRecorded: boolean;
}

const IN_MOTION: ReadonlySet<TaskStatus> = new Set(['building', 'verifying']);

export function doneCount(state: BandState): number {
	return state.tasks.filter((task) => task.status === 'done').length;
}

/**
 * The next step, by the rule in BRIEF.md: the first that holds wins. A
 * blocked task outranks running work, because it is the one thing on the
 * band that may need Simon while tasks are still in flight.
 */
export function nextStep(state: BandState): NextStep {
	const blocked = state.tasks.filter((task) => task.status === 'blocked');
	if (blocked.length === 1) {
		return {
			kind: 'blocked',
			phrase: `blocked: ${blocked[0].id}`,
			stage: 'build',
			needsSimon: true
		};
	}
	if (blocked.length > 1) {
		return {
			kind: 'blocked',
			phrase: `${blocked.length} blocked`,
			stage: 'build',
			needsSimon: true
		};
	}
	const running = state.tasks.filter((task) => IN_MOTION.has(task.status)).length;
	if (running > 0) {
		return { kind: 'running', phrase: `${running} running`, stage: 'build', needsSimon: false };
	}
	const remaining = state.tasks.length - doneCount(state);
	if (remaining > 0) {
		return { kind: 'to-start', phrase: `${remaining} to start`, stage: 'build', needsSimon: false };
	}
	if (!state.reportRecorded) {
		return { kind: 'report', phrase: 'record the report', stage: 'report', needsSimon: false };
	}
	return { kind: 'accept', phrase: 'ready for you to accept', stage: 'accept', needsSimon: true };
}

export function isInMotion(status: TaskStatus): boolean {
	return IN_MOTION.has(status);
}

const SLUG = 'inline-views';

export const bandStates: BandState[] = [
	{
		key: 'running',
		label: 'In progress: two tasks running',
		slug: SLUG,
		reportRecorded: false,
		tasks: [
			{ id: 'TM-121', status: 'done' },
			{ id: 'EVL-010', status: 'done' },
			{ id: 'TM-BUG-030', status: 'done' },
			{ id: 'TM-BUG-031', status: 'building' },
			{ id: 'EVL-BUG-005', status: 'verifying' }
		]
	},
	{
		key: 'blocked',
		label: 'Blocked: one task waits on Simon',
		slug: SLUG,
		reportRecorded: false,
		tasks: [
			{ id: 'TM-121', status: 'done' },
			{ id: 'EVL-010', status: 'done' },
			{ id: 'TM-BUG-030', status: 'done' },
			{ id: 'TM-BUG-031', status: 'blocked' },
			{ id: 'EVL-BUG-005', status: 'building' }
		]
	},
	{
		key: 'closing',
		label: 'Ready to close: tasks done, report next',
		slug: SLUG,
		reportRecorded: false,
		tasks: [
			{ id: 'TM-121', status: 'done' },
			{ id: 'EVL-010', status: 'done' },
			{ id: 'TM-BUG-030', status: 'done' },
			{ id: 'TM-BUG-031', status: 'done' },
			{ id: 'EVL-BUG-005', status: 'done' }
		]
	},
	{
		key: 'accept',
		label: 'Ready to close: waiting for acceptance',
		slug: SLUG,
		reportRecorded: true,
		tasks: [
			{ id: 'TM-121', status: 'done' },
			{ id: 'EVL-010', status: 'done' },
			{ id: 'TM-BUG-030', status: 'done' },
			{ id: 'TM-BUG-031', status: 'done' },
			{ id: 'EVL-BUG-005', status: 'done' }
		]
	}
];

export type ColourMode = 'dark' | 'light';
export const colourModes: ColourMode[] = ['dark', 'light'];
