import { describe, expect, it } from 'vitest';
import {
  DELHI_TRAIN_CATALOGUE,
  evaluatePreDeparture,
  getCatalogueSummary,
  getCatalogueTrain,
  queryDelhiCatalogue,
} from '@fog-mode/core';
import { FogModeApp } from '../services/journey-api/src/app';

describe('68-Train Delhi-Origin Pre-Departure Catalogue Integrity', () => {
  it('contains at least 60 distinct real train records with zero duplicate numbers', () => {
    expect(DELHI_TRAIN_CATALOGUE.length).toBeGreaterThanOrEqual(60);
    const numbers = new Set(DELHI_TRAIN_CATALOGUE.map((t) => t.trainNumber));
    expect(numbers.size).toBe(DELHI_TRAIN_CATALOGUE.length);
  });

  it('covers all 5 geographical regions and all 5 major Delhi terminals', () => {
    const summary = getCatalogueSummary();
    expect(summary.regionsCovered).toBe(5);
    expect(summary.uniqueOrigins).toBeGreaterThanOrEqual(5);
    expect(summary.uniqueDestinations).toBeGreaterThanOrEqual(30);
    expect(summary.liveDataSupported).toBe(0); // Honest NTES API status!
    expect(summary.historicalSimulatedOnly).toBe(DELHI_TRAIN_CATALOGUE.length);
  });

  it('strictly distinguishes non-NDLS Delhi terminals (no misattribution)', () => {
    expect(getCatalogueTrain('22457')?.originCode).toBe('ANVT'); // Dehradun VB
    expect(getCatalogueTrain('22425')?.originCode).toBe('ANVT'); // Ayodhya VB
    expect(getCatalogueTrain('22470')?.originCode).toBe('NZM');  // Khajuraho VB
    expect(getCatalogueTrain('12434')?.originCode).toBe('NZM');  // Chennai Rajdhani
    expect(getCatalogueTrain('22692')?.originCode).toBe('NZM');  // Bengaluru Rajdhani
    expect(getCatalogueTrain('12954')?.originCode).toBe('NZM');  // August Kranti
    expect(getCatalogueTrain('12916')?.originCode).toBe('DLI');  // Ashram Express
    expect(getCatalogueTrain('12986')?.originCode).toBe('DEE');  // Jaipur Double Decker
    expect(getCatalogueTrain('20473')?.originCode).toBe('DEE');  // Chetak Express
  });

  it('validates every record has valid HH:MM departure, positive distance, and honest provenance', () => {
    for (const t of DELHI_TRAIN_CATALOGUE) {
      expect(t.trainNumber).toMatch(/^\d{5}$/);
      expect(t.trainName.length).toBeGreaterThan(5);
      expect(t.scheduledDepartureLocal).toMatch(/^\d{2}:\d{2}$/);
      expect(t.distanceKm).toBeGreaterThan(200);
      expect(t.durationHr).toBeGreaterThan(2);
      expect(t.liveDataAvailability).toBe('unavailable');
      expect(t.historicalDataAvailability).toBe('simulated_only');
      expect(t.timetableSource.length).toBeGreaterThan(5);
      expect(t.verifiedAt).toBe('2026-12-19');
    }
  });

  it('supports search, origin filter, region filter, sorting, and pagination accurately', () => {
    const nzmOnly = queryDelhiCatalogue({ origin: 'NZM', pageSize: 50 });
    expect(nzmOnly.total).toBeGreaterThanOrEqual(8);
    expect(nzmOnly.items.every((t) => t.originCode === 'NZM')).toBe(true);

    const southOnly = queryDelhiCatalogue({ region: 'South', pageSize: 50 });
    expect(southOnly.total).toBeGreaterThanOrEqual(10);

    const katra = queryDelhiCatalogue({ q: 'Katra' });
    expect(katra.items.some((t) => t.trainNumber === '22439')).toBe(true);

    const p1 = queryDelhiCatalogue({ page: 1, pageSize: 12 });
    const p2 = queryDelhiCatalogue({ page: 2, pageSize: 12 });
    expect(p1.items.length).toBe(12);
    expect(p2.items.length).toBe(12);
    expect(p1.items[0]?.trainNumber).not.toBe(p2.items[0]?.trainNumber);
  });

  it('evaluates Pre-Departure Intelligence cleanly for every single train in the catalogue', () => {
    for (const t of DELHI_TRAIN_CATALOGUE) {
      const res = evaluatePreDeparture({
        trainNumber: t.trainNumber,
        windowDays: 30,
        incomingDelayMin: 60,
        incomingDataAgeMin: 5,
        rakeConfidence: t.rakeConfidence,
        passengerTravelDurationMin: 180,
        stationArrivalBufferMin: 45,
      });
      expect(res.train.trainNumber).toBe(t.trainNumber);
      expect(res.probabilities.pOnTime).toBeGreaterThanOrEqual(0);
      expect(res.probabilities.pOnTime).toBeLessThanOrEqual(1);
      expect(res.dataSource).toBe('simulated');
    }
  });

  it('REST API /pre-departure/catalogue and /pre-departure/compare return valid payloads', async () => {
    const app = new FogModeApp(false);
    const cat = await app.handle({ method: 'GET', path: '/pre-departure/catalogue', query: { region: 'East', pageSize: '20' }, headers: {} });
    expect(cat.status).toBe(200);
    expect((cat.body as any).total).toBeGreaterThanOrEqual(12);

    const cmp = await app.handle({
      method: 'POST',
      path: '/pre-departure/compare',
      query: {},
      headers: {},
      body: { trainNumbers: ['12302', '12306', '12314'], travelDurationMin: 180, stationBufferMin: 45 },
    });
    expect(cmp.status).toBe(200);
    expect((cmp.body as any).comparisons.length).toBe(3);
  });
});
