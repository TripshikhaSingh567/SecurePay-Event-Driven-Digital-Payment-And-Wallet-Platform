import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { publicApi } from '@/api/client';
import { ShieldCheck, Activity, Database, Server, Lock, Layers } from 'lucide-react';

export const HomePage: React.FC = () => {
  const { data: pingData, isLoading, error } = useQuery({
    queryKey: ['publicPing'],
    queryFn: publicApi.ping,
    refetchInterval: 15000,
  });

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      {/* Header */}
      <header className="border-b bg-white shadow-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <div className="bg-blue-600 p-2 rounded-lg text-white">
              <ShieldCheck className="h-6 w-6" />
            </div>
            <div>
              <span className="text-xl font-bold tracking-tight text-slate-900">SecurePay</span>
              <span className="ml-2 text-xs font-semibold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-300">
                Test Mode
              </span>
            </div>
          </div>
          <div className="flex items-center space-x-2 text-sm text-slate-500">
            <span>Phase 1: Foundation</span>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-10">
        {/* Test Mode Disclaimer */}
        <div className="mb-8 p-4 rounded-lg bg-amber-50 border border-amber-200 text-amber-900">
          <p className="text-sm font-medium">
            <strong>Notice:</strong> SecurePay is a simulated digital wallet and payment gateway platform developed as an academic solo major project.
            All monetary figures are simulated minor units (paise). It does not hold real bank funds or offer regulatory banking services.
          </p>
        </div>

        {/* Hero Section */}
        <div className="mb-10 text-center sm:text-left">
          <h1 className="text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">
            Secure Digital Wallet & Payments Platform
          </h1>
          <p className="mt-3 text-lg text-slate-600 max-w-3xl">
            Engineered with strict double-entry ledger accounting, transactional outbox pattern,
            Kafka-driven real-time fraud monitoring, and Keycloak OIDC authentication.
          </p>
        </div>

        {/* Backend Connectivity Status */}
        <div className="mb-8 bg-white border rounded-xl p-6 shadow-sm">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-3">
              <Activity className="h-5 w-5 text-blue-600" />
              <h2 className="text-base font-semibold text-slate-900">Backend Connectivity Check</h2>
            </div>
            <div>
              {isLoading && (
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-slate-100 text-slate-800">
                  Pinging...
                </span>
              )}
              {error && (
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-rose-100 text-rose-800">
                  Unreachable
                </span>
              )}
              {pingData && (
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-emerald-100 text-emerald-800">
                  Connected: {pingData.status}
                </span>
              )}
            </div>
          </div>
          <div className="mt-4 pt-4 border-t text-sm text-slate-600 flex flex-wrap gap-4">
            <div>
              <span className="font-medium text-slate-700">Target Endpoint:</span>{' '}
              <code className="text-xs bg-slate-100 px-2 py-1 rounded">GET /api/public/ping</code>
            </div>
            {pingData && (
              <div>
                <span className="font-medium text-slate-700">Server Time:</span>{' '}
                <span className="text-xs text-slate-500">{pingData.timestamp}</span>
              </div>
            )}
          </div>
        </div>

        {/* Foundation Architecture Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          <div className="bg-white border rounded-xl p-5 shadow-sm">
            <div className="p-2.5 rounded-lg bg-blue-50 text-blue-600 w-fit mb-3">
              <Server className="h-5 w-5" />
            </div>
            <h3 className="font-semibold text-slate-900">Spring Boot 4.1.1</h3>
            <p className="mt-1 text-xs text-slate-500">
              Spring Framework 7, Spring Security 7 with JWT resource server, Jackson 3.
            </p>
          </div>

          <div className="bg-white border rounded-xl p-5 shadow-sm">
            <div className="p-2.5 rounded-lg bg-emerald-50 text-emerald-600 w-fit mb-3">
              <Database className="h-5 w-5" />
            </div>
            <h3 className="font-semibold text-slate-900">PostgreSQL & Flyway</h3>
            <p className="mt-1 text-xs text-slate-500">
              PostgreSQL 16 with V1 baseline migration (outbox, idempotency, audit tables).
            </p>
          </div>

          <div className="bg-white border rounded-xl p-5 shadow-sm">
            <div className="p-2.5 rounded-lg bg-amber-50 text-amber-600 w-fit mb-3">
              <Layers className="h-5 w-5" />
            </div>
            <h3 className="font-semibold text-slate-900">Kafka 3.9 KRaft</h3>
            <p className="mt-1 text-xs text-slate-500">
              Transactional outbox publisher, 6 predefined topics, and dead-letter queue.
            </p>
          </div>

          <div className="bg-white border rounded-xl p-5 shadow-sm">
            <div className="p-2.5 rounded-lg bg-purple-50 text-purple-600 w-fit mb-3">
              <Lock className="h-5 w-5" />
            </div>
            <h3 className="font-semibold text-slate-900">Keycloak 26.7</h3>
            <p className="mt-1 text-xs text-slate-500">
              PKCE authorization code flow, securepay-api audience mapper, and role management.
            </p>
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className="border-t bg-white mt-auto py-6">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 text-center text-xs text-slate-500">
          SecurePay Platform &copy; 2026. Academic Solo Major Project.
        </div>
      </footer>
    </div>
  );
};
