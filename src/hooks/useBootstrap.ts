import { useCallback, useEffect, useState } from 'react';
import { apiFetch } from '../lib/api';
import type { Department } from '../shared/types';

export interface BootstrapData {
  academicYear: string;
  departments: Department[];
  sections: string[];
  adminStatus: {
    claimed: boolean;
    envConfigured: boolean;
  };
}

export function useBootstrap() {
  const [data, setData] = useState<BootstrapData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refetch = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await apiFetch<BootstrapData>('/api/v1/public/bootstrap');
      setData(res);
    } catch (err: any) {
      setError(err?.message || 'Could not load registration options.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    refetch();
  }, [refetch]);

  return { data, isLoading, isError: Boolean(error), error, refetch };
}
