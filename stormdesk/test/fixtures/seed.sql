-- Local test database: production schema plus a copy of the one published report (17 Nov 2026).
CREATE TABLE bulletins (slug TEXT PRIMARY KEY, issued_aest TEXT NOT NULL, published_utc TEXT NOT NULL, updated_utc TEXT NOT NULL, area TEXT NOT NULL, category TEXT NOT NULL, title TEXT NOT NULL, summary TEXT NOT NULL, body_text TEXT NOT NULL, source_notes TEXT, status TEXT NOT NULL DEFAULT 'published');
CREATE INDEX idx_bulletins_published ON bulletins(status, published_utc DESC);
INSERT OR IGNORE INTO bulletins(slug,issued_aest,published_utc,updated_utc,area,category,title,summary,body_text,source_notes,status) VALUES('toowoomba-storm-review-2026-11-16','2026-11-17T15:30:44+10:00','2026-11-17T05:30:44.290Z','2026-11-17T05:30:44.290Z','toowoomba','Storm review','Two storms, large hail and heavy rain: Toowoomba 16 November','An eyewitness account of two afternoon thunderstorms, with large hail, smaller hail and significant runoff.','On Monday 16 November, thunderstorms affected parts of the Toowoomba area. A local observer reported two separate storm periods during the afternoon. The first produced sparse hail estimated at golf-ball size (approximately 40–45 mm) lasting several minutes.

The later storm brought smaller hail, intense rain and strong surface runoff. Conditions then eased, with the heaviest activity reported east of the observation point.

A screenshot from the nearby USQ Toowoomba WeatherMation station showed 10.6 mm recorded since 9 am at approximately 4:16 pm AEST. This is a time-specific station reading, not the final daily rainfall total.

The SEQ Weather Intelligence morning model assessment identified elevated thunderstorm-development and organised-storm potential but classified the large-hail environment as ''Limited evidence''. That difference is a useful case for ongoing forecast-verification work.

This article combines a local eyewitness report with a nearby station screenshot. The hail dimensions and storm movement have not been independently confirmed by a calibrated observer or radar tracking. For official warnings, use the Bureau of Meteorology.','Local eyewitness account via ChatGPT; nearby USQ station screenshot; 16 November 2026.','published');
