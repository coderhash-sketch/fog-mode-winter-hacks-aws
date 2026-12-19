import { describe, expect, it } from 'vitest';
import {
  analyzeHistoricalDelays,
  evaluatePreDeparture,
  evaluatePreDepartureModels,
  PRE_DEPARTURE_TRAINS,
} from '@fog-mode/core';
import { FogModeApp } from '../services/journey-api/src/app';

describe('Pre-Departure Intelligence Engine — Section 15 Scenarios', () => {
  const baseInput = {
    trainNumber: '12560',
    windowDays: 30 as const,
    incomingDelayMin: 0,
    incomingDataAgeMin: 5,
    rakeConfidence: 'verified' as const,
    passengerTravelDurationMin: 210, // 3.5h
    stationArrivalBufferMin: 45,
    hoursBeforeDeparture: 6,
  };

  it('S1: incoming train arrives on time -> sufficient turnaround', () => {
    const res = evaluatePreDeparture({ ...baseInput, incomingDelayMin: 0 });
    expect(res.rakeAssessment.feasibilityState).toBe('sufficient_turnaround');
    expect(res.probabilities.pSevereDisruption).toBeLessThan(0.2);
  });

  it('S2–S4: escalating incoming delays (+1h, +5h, +12h) monotonically increase departure risk', () => {
    const r1 = evaluatePreDeparture({ ...baseInput, incomingDelayMin: 60 });
    const r5 = evaluatePreDeparture({ ...baseInput, incomingDelayMin: 300 });
    const r12 = evaluatePreDeparture({ ...baseInput, incomingDelayMin: 720 });
    expect(r5.probabilities.pSignificantDelay).toBeGreaterThan(r1.probabilities.pSignificantDelay);
    expect(r12.predictedDelayIntervalMin.median).toBeGreaterThanOrEqual(r5.predictedDelayIntervalMin.median);
    expect(r5.rakeAssessment.feasibilityState).toBe('severely_delayed_rake');
  });

  it('S5: unknown rake relationship does NOT blindly propagate incoming delay', () => {
    const verified = evaluatePreDeparture({ ...baseInput, incomingDelayMin: 360, rakeConfidence: 'verified' });
    const unknown = evaluatePreDeparture({ ...baseInput, incomingDelayMin: 360, rakeConfidence: 'unknown' });
    expect(unknown.predictedDelayIntervalMin.median).toBeLessThan(verified.predictedDelayIntervalMin.median);
    expect(unknown.confidence).toBe('Low');
    expect(unknown.rakeAssessment.feasibilityLabel.toLowerCase()).toContain('unknown');
  });

  it('S6: alternate spare rake decouples outgoing service from incoming delay', () => {
    const res = evaluatePreDeparture({ ...baseInput, incomingDelayMin: 360, alternateRakeAssigned: true });
    expect(res.rakeAssessment.feasibilityState).toBe('alternate_rake_assigned');
    expect(res.predictedDelayIntervalMin.median).toBeLessThan(120);
  });

  it('S7 & S8: official rescheduling and cancellation produce authoritative guidance', () => {
    const resched = evaluatePreDeparture({ ...baseInput, officialStatus: 'rescheduled', officialRescheduledDelayMin: 180 });
    expect(resched.passengerGuidance.code).toBe('official_reschedule');
    expect(resched.passengerGuidance.isOfficialConfirmation).toBe(true);
    expect(resched.probabilities.pRescheduled).toBe(1);

    const cancel = evaluatePreDeparture({ ...baseInput, officialStatus: 'cancelled' });
    expect(cancel.passengerGuidance.code).toBe('official_cancel');
    expect(cancel.probabilities.pCancelled).toBe(1);
    expect(cancel.probabilities.pOnTime).toBe(0);
    expect(cancel.notificationSeverity).toBe('critical');
  });

  it('S11–S13: incomplete history, live feed outage, and conflicting sources lower confidence', () => {
    const inc = evaluatePreDeparture({ ...baseInput, incompleteHistory: true });
    expect(inc.historical.incompleteDataWarning).toBe(true);
    expect(inc.confidence).toBe('Unknown');

    const outage = evaluatePreDeparture({ ...baseInput, liveFeedUnavailable: true, incomingDelayMin: 300 });
    expect(outage.confidence).toBe('Unknown');
    expect(outage.passengerGuidance.code).toBe('recheck_before_leaving');

    const conflict = evaluatePreDeparture({ ...baseInput, sourceConflict: true });
    expect(conflict.confidence).toBe('Low');
  });

  it('S15 & S16: passenger 4h away gets leave-home time & late-buffer warning', () => {
    const ok = evaluatePreDeparture({ ...baseInput, passengerTravelDurationMin: 240, stationArrivalBufferMin: 45, hoursBeforeDeparture: 6 });
    expect(ok.passengerGuidance.passengerBufferWarning).toBe(false);

    const late = evaluatePreDeparture({ ...baseInput, passengerTravelDurationMin: 240, stationArrivalBufferMin: 45, hoursBeforeDeparture: 3 });
    expect(late.passengerGuidance.passengerBufferWarning).toBe(true);
  });

  it('supports all 6 historical windows (7/14/30/90/180/365d) with observation counts', () => {
    const train = PRE_DEPARTURE_TRAINS[0]!;
    for (const w of [7, 14, 30, 90, 180, 365] as const) {
      const stats = analyzeHistoricalDelays(train, w);
      expect(stats.windowDays).toBe(w);
      expect(stats.observationCount).toBe(w);
      expect(stats.dataSource).toBe('simulated');
    }
  });

  it('chronological 5-model evaluation across 12h/6h/3h/1h produces valid metrics with caveat', () => {
    const report = evaluatePreDepartureModels('12560');
    expect(report.rows.length).toBe(20); // 5 models x 4 horizons
    expect(report.disclaimer).toContain('SIMULATION CAVEAT');
    expect(report.testSampleSize).toBeGreaterThan(50);
  });

  it('REST API endpoints /pre-departure/* return live engine results', async () => {
    const app = new FogModeApp(false);
    const list = await app.handle({ method: 'GET', path: '/pre-departure/trains', query: {}, headers: {} });
    expect(list.status).toBe(200);
    expect((list.body as any).trains.length).toBe(4);

    const evalRes = await app.handle({
      method: 'POST',
      path: '/pre-departure/evaluate',
      query: {},
      headers: {},
      body: { trainNumber: '12560', incomingDelayMin: 240, windowDays: 90 },
    });
    expect(evalRes.status).toBe(200);
    expect((evalRes.body as any).probabilities.pDelayed).toBeGreaterThan(0);

    const models = await app.handle({ method: 'GET', path: '/pre-departure/evaluate-models', query: { train: '12560' }, headers: {} });
    expect(models.status).toBe(200);
    expect((models.body as any).rows.length).toBe(20);
  });
});
