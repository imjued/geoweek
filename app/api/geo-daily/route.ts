import { NextResponse } from 'next/server';
import { createClient } from '@libsql/client';
import db from '@/lib/db';
import path from 'path';

interface DailyLogRow {
    id: string;
    date: string;
    time: string;
    project_id?: string;
    project_name?: string;
    category?: string;
    content: string;
    remarks?: string;
}

function normalizeLogs(rows: unknown[]): DailyLogRow[] {
    return rows.map((raw) => {
        const row = raw as Record<string, unknown>;
        return {
            id: String(row.id ?? ''),
            date: String(row.date ?? ''),
            time: String(row.time ?? ''),
            project_id: row.project_id ? String(row.project_id) : undefined,
            project_name: row.project_name ? String(row.project_name) : undefined,
            category: row.category ? String(row.category) : undefined,
            content: String(row.content ?? row.work_detail ?? ''),
            remarks: row.remarks ? String(row.remarks) : undefined,
        };
    });
}

function isHttpWebAppUrl(url: string): boolean {
    return /^https?:\/\//i.test(url) && !url.toLowerCase().includes('.turso.io');
}

export async function GET(request: Request) {
    const { searchParams } = new URL(request.url);
    const startDate = searchParams.get('startDate');
    const endDate = searchParams.get('endDate');

    if (!startDate || !endDate) {
        return NextResponse.json({ error: 'startDate and endDate are required' }, { status: 400 });
    }

    const querySql = `
        SELECT *
        FROM daily_logs
        WHERE date >= ? AND date <= ?
        ORDER BY date ASC, time ASC, created_at ASC
    `;

    const errors: string[] = [];

    // 1. GEO_DAILY_API_URL (또는 웹 URL 형태의 GEO_DAILY_DB_URL)로 geo_daily API 직접 호출
    const rawApiUrl = (process.env.GEO_DAILY_API_URL || '').trim();
    const rawCustomDbUrl = (process.env.GEO_DAILY_TURSO_DATABASE_URL || process.env.GEO_DAILY_DB_URL || '').trim();
    const effectiveApiUrl = rawApiUrl || (isHttpWebAppUrl(rawCustomDbUrl) ? rawCustomDbUrl : '');

    if (effectiveApiUrl) {
        try {
            const baseUrl = effectiveApiUrl.replace(/\/+$/, '').replace(/\/api\/logs\/range$/i, '');
            const targetUrl = `${baseUrl}/api/logs/range?startDate=${encodeURIComponent(startDate)}&endDate=${encodeURIComponent(endDate)}`;
            const apiRes = await fetch(targetUrl, { cache: 'no-store' });
            if (!apiRes.ok) {
                throw new Error(`HTTP ${apiRes.status} (${apiRes.statusText})`);
            }
            const data = await apiRes.json();
            if (!Array.isArray(data?.logs)) {
                throw new Error('응답 형식에 logs 배열이 없습니다.');
            }
            return NextResponse.json({ logs: normalizeLogs(data.logs), source: 'geo_daily_api' });
        } catch (err) {
            const msg = err instanceof Error ? err.message : String(err);
            console.warn('Failed to fetch from GEO_DAILY_API_URL:', msg);
            errors.push(`API 연결 실패: ${msg}`);
        }
    }

    // 2. GEO_DAILY_TURSO_DATABASE_URL 또는 GEO_DAILY_DB_URL 환경변수(Turso/libSQL)로 직접 조회
    const customDbUrl = !isHttpWebAppUrl(rawCustomDbUrl) ? rawCustomDbUrl : '';
    const customToken = (
        process.env.GEO_DAILY_TURSO_AUTH_TOKEN ||
        process.env.GEO_DAILY_AUTH_TOKEN ||
        process.env.TURSO_AUTH_TOKEN ||
        ''
    ).trim();

    if (customDbUrl) {
        try {
            const customDb = createClient({
                url: customDbUrl,
                authToken: customToken || undefined,
            });
            const { rows } = await customDb.execute({
                sql: querySql,
                args: [startDate, endDate]
            });
            return NextResponse.json({ logs: normalizeLogs(rows), source: 'geo_daily_env' });
        } catch (err) {
            const msg = err instanceof Error ? err.message : String(err);
            console.warn('Failed to query custom GEO_DAILY DB, trying default db...', msg);
            const hasDedicatedToken = Boolean(process.env.GEO_DAILY_TURSO_AUTH_TOKEN || process.env.GEO_DAILY_AUTH_TOKEN);
            errors.push(
                hasDedicatedToken
                    ? `Turso DB 연결 실패: ${msg}`
                    : `Turso DB 연결 실패(GEO_DAILY_AUTH_TOKEN 미설정): ${msg}`
            );
        }
    }

    // 3. 동일한 Turso DB를 공유하는 경우 (기본 db 인스턴스에서 daily_logs 조회)
    try {
        const { rows } = await db.execute({
            sql: querySql,
            args: [startDate, endDate]
        });
        return NextResponse.json({ logs: normalizeLogs(rows), source: 'shared_db' });
    } catch (sharedErr) {
        // 4. daily_logs 테이블이 없거나 로컬 개발 환경인 경우 인접한 geo_daily 로컬 SQLite 파일 시도
        try {
            const siblingDbPath = path.resolve(process.cwd(), '../geo_daily/database.sqlite');
            const localGeoDailyDb = createClient({
                url: `file:${siblingDbPath}`,
            });
            const { rows } = await localGeoDailyDb.execute({
                sql: querySql,
                args: [startDate, endDate]
            });
            return NextResponse.json({ logs: normalizeLogs(rows), source: 'local_sibling_db' });
        } catch (localErr) {
            console.error('Failed to fetch daily_logs from all sources:', sharedErr, localErr);
            const detail = errors.length > 0
                ? `\n[상세 원인] ${errors.join(' / ')}`
                : '\n[원인] Vercel 환경변수에 GEO_DAILY_API_URL (또는 GEO_DAILY_DB_URL + GEO_DAILY_AUTH_TOKEN)이 설정되어 있지 않습니다.';
            return NextResponse.json(
                { error: `geo_daily 데이터베이스(daily_logs 테이블)에 연결할 수 없습니다.${detail}` },
                { status: 500 }
            );
        }
    }
}
