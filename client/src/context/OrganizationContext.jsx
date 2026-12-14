import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useAuth } from './AuthContext';
import * as organizationApi from '../services/organizationApi';
import * as membershipApi from '../services/membershipApi';

const OrganizationContext = createContext(null);
const MEMBER_PAGE_SIZE = 100;

async function resolveCurrentUserRole(organizationId, userId) {
  let page = 1;

  while (true) {
    const result = await membershipApi.list(organizationId, {
      page,
      limit: MEMBER_PAGE_SIZE,
    });
    const ownMembership = result.items.find((member) => member.userId === userId);
    if (ownMembership) return ownMembership.role;
    if (result.items.length === 0 || page * MEMBER_PAGE_SIZE >= result.total) return null;
    page += 1;
  }
}

export function OrganizationProvider({ children }) {
  const { user, capabilities, isAuthenticated } = useAuth();
  const epochRef = useRef(0);
  const memberships = useMemo(() => capabilities?.memberships ?? [], [capabilities]);

  const [organizations, setOrganizations] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [organization, setOrganization] = useState(null);
  const [members, setMembers] = useState([]);
  const [role, setRole] = useState(null);

  const [listState, setListState] = useState('idle');
  const [detailState, setDetailState] = useState('idle');
  const [error, setError] = useState(null);

  const clearOrganizationData = useCallback(() => {
    epochRef.current += 1;
    setSelectedId(null);
    setOrganization(null);
    setMembers([]);
    setRole(null);
    setDetailState('idle');
  }, []);

  const loadOrganizations = useCallback(async () => {
    if (!isAuthenticated) return [];
    const epoch = ++epochRef.current;
    setListState('loading');
    setError(null);
    try {
      const result = await organizationApi.list({ page: 1, limit: 100 });
      if (epochRef.current !== epoch) return [];
      setOrganizations(result.items);
      setListState('ready');
      return result.items;
    } catch (apiError) {
      if (epochRef.current === epoch) {
        setError(apiError);
        setListState('error');
      }
      return [];
    }
  }, [isAuthenticated]);

  const selectOrganization = useCallback(
    async (organizationId) => {
      epochRef.current += 1;
      const epoch = epochRef.current;

      setSelectedId(organizationId);
      setOrganization(null);
      setMembers([]);
      setRole(null);
      setError(null);

      if (!organizationId || !isAuthenticated || !user?.id) {
        setDetailState('idle');
        return;
      }

      setDetailState('loading');
      try {
        const capabilityRole = memberships.find(
          (membership) => String(membership.organizationId) === String(organizationId),
        )?.role;
        const [organizationResult, memberResult] = await Promise.all([
          organizationApi.get(organizationId),
          membershipApi.list(organizationId, { page: 1, limit: MEMBER_PAGE_SIZE }),
        ]);
        const currentRole =
          capabilityRole ?? (await resolveCurrentUserRole(organizationId, user.id));
        if (epochRef.current !== epoch) return;

        setOrganization(organizationResult);
        setMembers(memberResult.items);
        setRole(currentRole);
        setDetailState(currentRole ? 'ready' : 'forbidden');
      } catch (apiError) {
        if (epochRef.current !== epoch) return;
        setError(apiError);
        setDetailState('error');
      }
    },
    [isAuthenticated, user?.id, memberships],
  );

  useEffect(() => {
    if (!isAuthenticated) {
      epochRef.current += 1;
      setOrganizations([]);
      clearOrganizationData();
      setListState('idle');
    }
  }, [isAuthenticated, clearOrganizationData]);

  const value = useMemo(
    () => ({
      organizations,
      memberships,
      selectedId,
      organization,
      members,
      role,
      listState,
      detailState,
      error,
      loadOrganizations,
      selectOrganization,
      clearOrganizationData,
      setOrganization,
      setMembers,
      setRole,
    }),
    [
      organizations,
      memberships,
      selectedId,
      organization,
      members,
      role,
      listState,
      detailState,
      error,
      loadOrganizations,
      selectOrganization,
      clearOrganizationData,
    ],
  );

  return <OrganizationContext.Provider value={value}>{children}</OrganizationContext.Provider>;
}

export function useOrganization() {
  const context = useContext(OrganizationContext);
  if (!context) throw new Error('useOrganization must be used inside OrganizationProvider');
  return context;
}
