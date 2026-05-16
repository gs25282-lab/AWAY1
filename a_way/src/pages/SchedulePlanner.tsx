import React, { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { doc, updateDoc, onSnapshot, getDoc, collection, query, where, getDocs, arrayUnion, setDoc, serverTimestamp } from 'firebase/firestore';
import { db, auth } from '../lib/firebase';
import { UserProfile, Schedule, Place, TravelMode, ScheduleStatus, RouteSegment, TransitOption } from '../types';
import { Map, AdvancedMarker, useMap, useMapsLibrary } from '@vis.gl/react-google-maps';
import { motion, AnimatePresence, Reorder } from 'motion/react';
import { 
  Edit,
  Plus, MapPin, Clock, 
  Trash2, GripVertical,
  Sparkles, Wand2, TrendingUp,
  Bus, Train, Footprints, ChevronDown, ChevronUp,
  ArrowRight, Users, UserPlus, X, MessageSquare
} from 'lucide-react';
import { optimizeRoute, getSmartRecommendation, recommendMeetingTime } from '../services/geminiService';
import { format } from 'date-fns';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import ScheduleChat from '../components/ScheduleChat';

function TransitSegmentInfo({ segment, travelMode }: { segment: RouteSegment | null, travelMode: TravelMode }) {
  const [expanded, setExpanded] = useState(false);

  if (!segment) {
    return (
      <div className="flex items-center gap-3 text-stone-300 py-4">
        {travelMode === TravelMode.WALKING ? <Footprints size={14} /> : travelMode === TravelMode.TRANSIT ? <Bus size={14} /> : <Clock size={14} />}
        <span className="text-[10px] font-bold uppercase tracking-tighter italic">경로 계산 중...</span>
      </div>
    );
  }

  const primaryOption = segment.options[0];

  return (
    <div className="space-y-2">
      <button 
        onClick={() => setExpanded(!expanded)}
        className="w-full flex items-center justify-between group p-3 bg-stone-50 hover:bg-white border border-stone-100 rounded-xl transition-all"
      >
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-white border border-stone-100 flex items-center justify-center shadow-sm text-stone-600">
            {travelMode === TravelMode.WALKING ? <Footprints size={16} /> : travelMode === TravelMode.TRANSIT ? <Bus size={16} /> : <Clock size={16} />}
          </div>
          <div className="text-left">
            <p className="text-[11px] font-bold text-stone-900 flex items-center gap-2">
              {primaryOption.totalDuration}분 소요
              {primaryOption.departureTime && (
                <span className="text-indigo-600 font-black px-1.5 py-0.5 bg-indigo-50 rounded text-[9px] uppercase">
                  {primaryOption.departureTime}
                </span>
              )}
            </p>
            <div className="flex items-center gap-1.5">
               {primaryOption.steps.map((step, i) => (
                 <span key={i} className="flex items-center gap-1">
                   {step.type === 'BUS' && <Bus size={10} className="text-stone-400" />}
                   {step.type === 'SUBWAY' && <Train size={10} className="text-stone-400" />}
                   {step.type === 'WALK' && <Footprints size={10} className="text-stone-400" />}
                   <span className="text-[9px] font-bold text-stone-500">{step.lineName || (step.type === 'WALK' ? '도보' : '')}</span>
                   {i < primaryOption.steps.length - 1 && <ArrowRight size={8} className="text-stone-300" />}
                 </span>
               ))}
            </div>
          </div>
        </div>
        {expanded ? <ChevronUp size={14} className="text-stone-300" /> : <ChevronDown size={14} className="text-stone-300" />}
      </button>

      <AnimatePresence>
        {expanded && (
          <motion.div 
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="overflow-hidden space-y-3"
          >
            {segment.options.map((opt, idx) => (
              <div key={opt.id} className={cn(
                "p-4 rounded-2xl border bg-white space-y-3",
                idx === 0 ? "border-indigo-100 shadow-sm" : "border-stone-100 opacity-70"
              )}>
                <div className="flex items-center justify-between mb-1">
                  <span className="text-[9px] font-black uppercase text-indigo-500 tracking-widest">Option {idx + 1}</span>
                  <span className="text-[10px] font-bold text-stone-900">{opt.totalDuration}분</span>
                </div>
                <div className="space-y-3">
                  {opt.steps.map((step, sidx) => (
                    <div key={sidx} className="flex gap-3">
                      <div className="flex flex-col items-center gap-1">
                        <div className={cn(
                          "w-5 h-5 rounded-full flex items-center justify-center border-2 border-white shadow-sm ring-1 ring-stone-100",
                          step.type === 'BUS' ? "bg-amber-100 text-amber-700" : 
                          step.type === 'SUBWAY' ? "bg-stone-800 text-white" : 
                          "bg-stone-50 text-stone-400"
                        )}>
                          {step.type === 'BUS' ? <Bus size={10} /> : 
                           step.type === 'SUBWAY' ? <Train size={10} /> : 
                           <Footprints size={10} />}
                        </div>
                        {sidx < opt.steps.length - 1 && <div className="w-px h-full bg-stone-100" />}
                      </div>
                      <div className="flex-1 pb-1">
                        <p className="text-[11px] font-bold text-stone-900 leading-none mb-1">
                          {step.lineName && <span className="bg-stone-100 px-1 py-0.5 rounded mr-1.5">{step.lineName}</span>}
                          {step.instruction}
                        </p>
                        <p className="text-[9px] text-stone-400">{step.durationMinutes}분</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

const MOCK_PLACES_POOL: Place[] = [
  { placeId: 'm1', name: '남산타워', address: '서울특별시 용산구 남산공원길 105', lat: 37.5512, lng: 126.9882, addedBy: 'mock' },
  { placeId: 'm2', name: '경복궁', address: '서울특별시 종로구 사직로 161', lat: 37.5796, lng: 126.9770, addedBy: 'mock' },
  { placeId: 'm3', name: '북촌 한옥마을', address: '서울특별시 종로구 계동길 37', lat: 37.5826, lng: 126.9836, addedBy: 'mock' },
  { placeId: 'm4', name: '성수동 카페거리', address: '서울특별시 성동구 성수동', lat: 37.5445, lng: 127.0560, addedBy: 'mock' },
  { placeId: 'm5', name: '익선동 한옥거리', address: '서울특별시 종로구 익선동', lat: 37.5744, lng: 126.9897, addedBy: 'mock' },
  { placeId: 'm6', name: '한강공원 반포지구', address: '서울특별시 서초구 신반포로11길 40', lat: 37.5113, lng: 126.9947, addedBy: 'mock' },
  { placeId: 'm7', name: '가로수길', address: '서울특별시 강남구 신사동 가로수길', lat: 37.5203, lng: 127.0230, addedBy: 'mock' },
];

const CATEGORIES = [
  { label: '식당', value: 'restaurant' },
  { label: '카페', value: 'cafe' },
  { label: '명소', value: 'attraction' },
  { label: '쇼핑', value: 'shopping' },
  { label: '기타', value: 'other' }
];

function cn(...inputs: any[]) {
  return inputs.filter(Boolean).join(' ');
}

export default function SchedulePlanner() {
  const { id } = useParams<{ id: string }>();
  const [schedule, setSchedule] = useState<Schedule | null>(null);
  const [loading, setLoading] = useState(true);
  const [optimizing, setOptimizing] = useState(false);
  const [recommendation, setRecommendation] = useState<string | null>(null);
  const [showMockList, setShowMockList] = useState(false);
  const [showCustomForm, setShowCustomForm] = useState(false);
  const [customPlace, setCustomPlace] = useState({ name: '', address: '', category: 'other' });
  const [showInviteModal, setShowInviteModal] = useState(false);
  const [showMemoEdit, setShowMemoEdit] = useState(false);
  const [editMemoText, setEditMemoText] = useState('');
  const [friends, setFriends] = useState<UserProfile[]>([]);
  const [memberProfiles, setMemberProfiles] = useState<UserProfile[]>([]);
  const [timeRecommendations, setTimeRecommendations] = useState<Array<{ date: string, time: string, reason: string }>>([]);
  const [analyzingTimes, setAnalyzingTimes] = useState(false);
  const [showMeetingPointSearch, setShowMeetingPointSearch] = useState(false);
  const [manualMeetingPoint, setManualMeetingPoint] = useState('');
  const [isManualMP, setIsManualMP] = useState(false);
  const [manualPlaceName, setManualPlaceName] = useState('');
  const [showManualPlaceInput, setShowManualPlaceInput] = useState(false);
  const [showChat, setShowChat] = useState(false);
  const navigate = useNavigate();
  
  const map = useMap();
  const placesLib = useMapsLibrary('places');
  const routesLib = useMapsLibrary('routes');
  const [polylines, setPolylines] = useState<google.maps.Polyline[]>([]);
  
  const inputRef = useRef<HTMLInputElement>(null);
  const autocompleteRef = useRef<any>(null);

  useEffect(() => {
    if (!id) return;
    const unsubscribe = onSnapshot(doc(db, 'schedules', id), (doc) => {
      if (doc.exists()) {
        setSchedule({ id: doc.id, ...doc.data() } as Schedule);
      }
      setLoading(false);
    });
    return unsubscribe;
  }, [id]);

  useEffect(() => {
    if (!schedule?.members || schedule.members.length === 0) return;
    
    const fetchMembers = async () => {
      const q = query(collection(db, 'users'), where('uid', 'in', schedule.members.slice(0, 10)));
      const snap = await getDocs(q);
      setMemberProfiles(snap.docs.map(d => d.data() as UserProfile));
    };
    fetchMembers();
  }, [schedule?.members]);

  useEffect(() => {
    if (!auth.currentUser) return;
    const fetchFriends = async () => {
      const userSnap = await getDoc(doc(db, 'users', auth.currentUser!.uid));
      const userData = userSnap.data();
      if (userData?.friends?.length > 0) {
        const q = query(collection(db, 'users'), where('uid', 'in', userData.friends.slice(0, 10)));
        const snap = await getDocs(q);
        setFriends(snap.docs.map(d => d.data() as UserProfile));
      }
    };
    fetchFriends();
  }, []);

  const inviteFriend = async (friendId: string) => {
    if (!id || !schedule || !auth.currentUser) return;
    if (schedule.members.includes(friendId)) return;
    
    try {
      const myDocSnap = await getDoc(doc(db, 'users', auth.currentUser.uid));
      const myDisplayName = myDocSnap.data()?.displayName || auth.currentUser.displayName || '누군가';
      const myPhotoURL = myDocSnap.data()?.photoURL || auth.currentUser.photoURL || '';

      const notifRef = doc(collection(db, 'notifications'));
      await setDoc(notifRef, {
        id: notifRef.id,
        toUserId: friendId,
        fromUserId: auth.currentUser.uid,
        fromUserName: myDisplayName,
        fromUserPhoto: myPhotoURL,
        type: 'schedule_invite',
        status: 'pending',
        data: {
          scheduleId: id,
          scheduleTitle: schedule.title || '나들이'
        },
        createdAt: serverTimestamp()
      });
      alert('초대 요청을 보냈습니다. 상대방이 수락하면 참여하게 됩니다.');
    } catch (error) {
      console.error("Error inviting friend:", error);
    }
  };

  const handleUpdateTitle = async () => {
    if (!id || !schedule) return;
    const newTitle = window.prompt('나들이 이름을 수정하세요:', schedule.title || '');
    if (newTitle !== null) {
      await updateDoc(doc(db, 'schedules', id), { title: newTitle });
    }
  };

  const handleUpdateDate = async (newDate: string) => {
    if (!id || !schedule) return;
    await updateDoc(doc(db, 'schedules', id), { date: newDate });
  };

  const handleAnalyzeMeetingTimes = async () => {
    if (!schedule?.members || schedule.members.length === 0) return;
    setAnalyzingTimes(true);
    try {
      const membersData = await Promise.all(schedule.members.map(async (uid) => {
        const userRef = doc(db, 'users', uid);
        const userSnap = await getDoc(userRef);
        const userData = userSnap.data();
        
        const availCol = collection(db, 'users', uid, 'availability');
        const availSnap = await getDocs(availCol);
        const availability: Record<string, any> = {};
        availSnap.docs.forEach(d => {
          availability[d.id] = d.data();
        });

        return {
          name: userData?.displayName || uid,
          availability
        };
      }));

      const { recommendations } = await recommendMeetingTime(membersData);
      setTimeRecommendations(recommendations);
    } catch (error) {
      console.error("Error analyzing times:", error);
    } finally {
      setAnalyzingTimes(false);
    }
  };

  useEffect(() => {
    if (!placesLib || !inputRef.current || process.env.GOOGLE_MAPS_PLATFORM_KEY === '') return;

    const autocomplete = new (google.maps.places as any).PlaceAutocompleteElement({
      fields: ['id', 'displayName', 'formattedAddress', 'location', 'regularOpeningHours']
    });

    autocompleteRef.current = autocomplete;
    
    const container = document.getElementById('search-container');
    if (container) {
      container.appendChild(autocomplete as unknown as Node);
    }

    const listener = (event: any) => {
      const place = event.target.value;
      if (place) {
        addPlace(place);
      }
    };

    autocomplete.addEventListener('gmp-placeselect', listener);

    const meetingPointAutocomplete = new (google.maps.places as any).PlaceAutocompleteElement({
      fields: ['id', 'displayName', 'formattedAddress', 'location']
    });

    const meetingPointContainer = document.getElementById('meeting-point-search');
    if (meetingPointContainer) {
      meetingPointContainer.appendChild(meetingPointAutocomplete as unknown as Node);
    }

    const meetingListener = async (event: any) => {
      const place = event.target.value;
      if (place && id) {
        const mp: Place = {
          placeId: place.id,
          name: place.displayName,
          address: place.formattedAddress,
          lat: place.location.lat(),
          lng: place.location.lng(),
          addedBy: auth.currentUser?.uid || ''
        };
        // Explicitly allowed for all members
        await updateDoc(doc(db, 'schedules', id), { meetingPoint: mp });
        setShowMeetingPointSearch(false);
      }
    };
    meetingPointAutocomplete.addEventListener('gmp-placeselect', meetingListener);

    return () => {
      autocomplete.removeEventListener('gmp-placeselect', listener);
      meetingPointAutocomplete.removeEventListener('gmp-placeselect', meetingListener);
      if (container && autocomplete.parentElement === container) {
        container.removeChild(autocomplete);
      }
      if (meetingPointContainer && meetingPointAutocomplete.parentElement === meetingPointContainer) {
        meetingPointContainer.removeChild(meetingPointAutocomplete);
      }
    };
  }, [placesLib]);

  useEffect(() => {
    if (!schedule) return;
    setEditMemoText(schedule.memo || '');
  }, [schedule?.memo]);

  const handleUpdateMemo = async () => {
    if (!id || !schedule) return;
    await updateDoc(doc(db, 'schedules', id), { memo: editMemoText });
    setShowMemoEdit(false);
  };

  const handleManualMeetingPoint = async () => {
    if (!id || !manualMeetingPoint) return;
    const mp: Place = {
      placeId: `manual-${Date.now()}`,
      name: manualMeetingPoint,
      address: '직접 입력한 장소',
      lat: schedule?.places?.[0]?.lat || 37.5665,
      lng: schedule?.places?.[0]?.lng || 126.9780,
      addedBy: auth.currentUser?.uid || ''
    };
    await updateDoc(doc(db, 'schedules', id), { meetingPoint: mp });
    setIsManualMP(false);
    setManualMeetingPoint('');
  };

  const handleAddManualPlace = async () => {
    if (!id || !manualPlaceName) return;
    const newPlace: Place = {
      placeId: `manual-p-${Date.now()}`,
      name: manualPlaceName,
      address: '직접 추가한 장소',
      lat: schedule?.places?.[0]?.lat || 37.5665,
      lng: schedule?.places?.[0]?.lng || 126.9780,
      addedBy: auth.currentUser?.uid || ''
    };
    const updatedPlaces = [...(schedule?.places || []), newPlace];
    await updateDoc(doc(db, 'schedules', id), {
      places: updatedPlaces,
      optimizedOrder: []
    });
    setManualPlaceName('');
    setShowManualPlaceInput(false);
  };

  const handleAddCustomPlace = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!id || !schedule || !customPlace.name) return;

    const newPlace: Place = {
      placeId: `custom-${Date.now()}`,
      name: customPlace.name,
      address: customPlace.address || '주소 없음',
      category: customPlace.category,
      lat: schedule.places.length > 0 ? schedule.places[0].lat + (Math.random() - 0.5) * 0.01 : 37.5665,
      lng: schedule.places.length > 0 ? schedule.places[0].lng + (Math.random() - 0.5) * 0.01 : 126.9780,
      addedBy: auth.currentUser?.uid || 'anonymous'
    };

    const updatedPlaces = [...schedule.places, newPlace];
    await updateDoc(doc(db, 'schedules', id), {
      places: updatedPlaces,
      optimizedOrder: []
    });
    setCustomPlace({ name: '', address: '', category: 'other' });
    setShowCustomForm(false);
  };

  useEffect(() => {
    if (!routesLib || !map || !schedule || schedule.places.length < 2 || !process.env.GOOGLE_MAPS_PLATFORM_KEY) {
      polylines.forEach(p => p.setMap(null));
      setPolylines([]);
      return;
    }

    const calculateRoute = async () => {
      if (!routesLib || !routesLib.Route) return;
      const order = schedule.optimizedOrder.length > 0 ? schedule.optimizedOrder : schedule.places.map((_, i) => i);
      const orderedPlaces = order.map(i => schedule.places[i]);
      
      const waypoints = orderedPlaces.slice(1, -1).map(p => ({
        location: { latLng: { latitude: p.lat, longitude: p.lng } }
      }));
      
      polylines.forEach(p => p.setMap(null));
      const newPolylines: google.maps.Polyline[] = [];
      
      try {
        const { routes } = await (routesLib.Route as any).computeRoutes({
          origin: { latLng: { latitude: orderedPlaces[0].lat, longitude: orderedPlaces[0].lng } },
          destination: { latLng: { latitude: orderedPlaces[orderedPlaces.length - 1].lat, longitude: orderedPlaces[orderedPlaces.length - 1].lng } },
          intermediates: waypoints,
          travelMode: schedule.travelMode,
          fields: ['path', 'distanceMeters', 'durationMillis', 'viewport']
        });

        if (routes?.[0]) {
          const poly = routes[0].createPolylines();
          poly.forEach((p: any) => p.setMap(map));
          newPolylines.push(...poly);
          setPolylines(newPolylines);
          if (routes[0].viewport) map.fitBounds(routes[0].viewport);
        }
      } catch (err) {
        console.error("Route calculation error:", err);
      }
    };

    calculateRoute();
  }, [routesLib, map, schedule?.optimizedOrder, schedule?.places, schedule?.travelMode]);

  const addPlace = async (p: google.maps.places.Place) => {
    if (!id || !schedule || !p.location) return;
    
    const newPlace: Place = {
      placeId: p.id || '',
      name: p.displayName || 'Unknown Place',
      address: p.formattedAddress || '',
      lat: p.location.lat(),
      lng: p.location.lng(),
      addedBy: auth.currentUser?.uid || '',
    };

    const updatedPlaces = [...schedule.places, newPlace];
    await updateDoc(doc(db, 'schedules', id), {
      places: updatedPlaces,
      optimizedOrder: []
    });
  };

  const removePlace = async (index: number) => {
    if (!id || !schedule) return;
    const updatedPlaces = schedule.places.filter((_, i) => i !== index);
    await updateDoc(doc(db, 'schedules', id), {
      places: updatedPlaces,
      optimizedOrder: []
    });
  };

  const handleReorder = async (newOrderedPlaces: Place[]) => {
    if (!id || !schedule) return;
    
    // Find the new order of indices based on placeId matching
    const newOrder = newOrderedPlaces.map(p => {
      return schedule.places.findIndex(sp => sp.placeId === p.placeId);
    });

    await updateDoc(doc(db, 'schedules', id), {
      optimizedOrder: newOrder,
      optimizationSummary: "사용자가 장소 순서를 수동으로 변경했습니다."
    });
  };

  const handleOptimize = async () => {
    if (!id || !schedule || schedule.places.length < 2) return;
    setOptimizing(true);
    try {
      const { optimizedOrder, summary, routeSegments } = await optimizeRoute(schedule.places, schedule.travelMode, schedule.date);
      await updateDoc(doc(db, 'schedules', id), {
        optimizedOrder,
        optimizationSummary: summary,
        routeSegments: routeSegments || [],
        lastOptimizedAt: new Date().toISOString()
      });
      
      const recommendationText = await getSmartRecommendation(schedule.places, schedule.travelMode);
      setRecommendation(recommendationText);
    } catch (error) {
      console.error(error);
    } finally {
      setOptimizing(false);
    }
  };

  const changeTravelMode = async (mode: TravelMode) => {
    if (!id) return;
    await updateDoc(doc(db, 'schedules', id), { travelMode: mode });
  };

  const [mobilePanelOpen, setMobilePanelOpen] = useState(false);
  const [isMobile, setIsMobile] = useState(window.innerWidth < 640);

  useEffect(() => {
    const handleResize = () => setIsMobile(window.innerWidth < 640);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  if (loading || !schedule) return <div className="h-full flex items-center justify-center">로딩 중...</div>;

  const currentOrder = schedule.optimizedOrder.length > 0 ? schedule.optimizedOrder : schedule.places.map((_, i) => i);
  const orderedPlaces = currentOrder.map(i => schedule.places[i]);

  return (
    <div className="h-full flex flex-col overflow-hidden bg-stone-50">
      {/* Map Section - Mobile Header Style */}
      <div className="w-full h-[35vh] flex-shrink-0 relative bg-stone-200 border-b border-stone-200 shadow-sm z-10">
        {process.env.GOOGLE_MAPS_PLATFORM_KEY ? (
          <Map
            defaultCenter={{ lat: 37.5665, lng: 126.9780 }}
            defaultZoom={13}
            mapId="e862088863f6498f"
            internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
            className="h-full w-full"
          >
            {orderedPlaces.map((p, i) => (
              <AdvancedMarker key={`${p.placeId}-${i}`} position={{ lat: p.lat, lng: p.lng }} title={p.name}>
                <div className="w-8 h-8 bg-black text-white rounded-full flex items-center justify-center font-bold border-2 border-white shadow-xl scale-110">
                  {i + 1}
                </div>
              </AdvancedMarker>
            ))}
          </Map>
        ) : (
          <div className="h-full w-full relative bg-stone-100 overflow-hidden rounded-xl border border-stone-200">
            {/* Map pseudo-graphics */}
            <div className="absolute inset-0 opacity-10" style={{ 
              backgroundImage: 'radial-gradient(#a8a29e 1.5px, transparent 1.5px)',
              backgroundSize: '30px 30px'
            }} />
            
            {/* Path */}
            {orderedPlaces.length > 1 && (
              <svg className="absolute inset-0 w-full h-full pointer-events-none">
                <defs>
                  <filter id="glow">
                    <feGaussianBlur stdDeviation="2" result="coloredBlur"/>
                    <feMerge>
                      <feMergeNode in="coloredBlur"/>
                      <feMergeNode in="SourceGraphic"/>
                    </feMerge>
                  </filter>
                </defs>
                <motion.path
                  key={currentOrder.join(',')}
                  initial={{ pathLength: 0, opacity: 0 }}
                  animate={{ pathLength: 1, opacity: 1 }}
                  transition={{ duration: 1.5, ease: "easeInOut" }}
                  d={`M ${orderedPlaces.map((p, i) => `${(p.lng - 126.9) * 2000 + 400},${(37.6 - p.lat) * 2000 + 300}`).join(' L ')}`}
                  fill="none"
                  stroke={schedule.optimizedOrder.length > 0 ? "#4f46e5" : "#44403c"}
                  strokeWidth="4"
                  strokeDasharray={schedule.optimizedOrder.length > 0 ? "none" : "8 8"}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  filter="url(#glow)"
                />
              </svg>
            )}

            {/* Markers */}
            {orderedPlaces.map((p, i) => (
              <div
                key={`${p.placeId}-${i}`}
                style={{
                  position: 'absolute',
                  left: `${(p.lng - 126.9) * 2000 + 400}px`,
                  top: `${(37.6 - p.lat) * 2000 + 300}px`
                }}
                className="transform -translate-x-1/2 -translate-y-1/2 cursor-pointer group"
              >
                <div className={cn(
                  "w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold border-2 border-white shadow-lg transition-transform group-hover:scale-125",
                  schedule.optimizedOrder.length > 0 ? "bg-indigo-600 text-white" : "bg-stone-900 text-stone-50"
                )}>
                  {i + 1}
                </div>
                <div className="absolute top-full left-1/2 -translate-x-1/2 mt-1 px-2 py-1 bg-white text-[10px] whitespace-nowrap rounded shadow opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none">
                  {p.name}
                </div>
              </div>
            ))}
          </div>
        )}
        
        {/* Toggle Button for Map Height */}
        <button 
          onClick={() => setMobilePanelOpen(!mobilePanelOpen)}
          className="absolute -bottom-5 left-1/2 -translate-x-1/2 w-12 h-10 bg-white border border-stone-200 rounded-2xl shadow-lg flex items-center justify-center text-stone-400 active:scale-95 transition-all z-20"
        >
          {mobilePanelOpen ? <ChevronUp size={20} /> : <ChevronDown size={20} />}
        </button>
      </div>

      <div className={cn(
        "flex-1 overflow-y-auto bg-white transition-all pb-32",
        mobilePanelOpen ? "h-0" : "h-full"
      )}>
        <div className="p-6 space-y-6">
          <header className="space-y-4">
            <div className="flex justify-between items-start">
              <div>
                <h2 className="text-[10px] font-mono font-bold uppercase tracking-widest text-pink-300">Space for Voyager</h2>
                <div className="flex items-center gap-2 group cursor-pointer" onClick={handleUpdateTitle}>
                  <h1 className="text-2xl font-display italic text-stone-900 border-b-2 border-transparent group-hover:border-pink-200 transition-all">
                    {schedule.title || '나들이'}
                  </h1>
                  <Edit size={14} className="text-stone-300 opacity-0 group-hover:opacity-100 transition-opacity" />
                </div>

                <div 
                  className="mt-2 group cursor-pointer" 
                  onClick={() => setShowMemoEdit(true)}
                >
                  <p className="text-xs text-stone-400 leading-relaxed max-w-xs flex items-center gap-2">
                    {schedule.memo || "일정 메모를 입력해보세요..."}
                    <Edit size={10} className="opacity-0 group-hover:opacity-100 transition-opacity" />
                  </p>
                </div>
                
                {/* Members List */}
                <div className="flex items-center gap-4 mt-4">
                  <div className="flex items-center gap-3">
                    <div className="flex -space-x-2">
                      {memberProfiles.map(m => (
                        <div 
                          key={m.uid} 
                          onClick={() => navigate(`/profile/${m.uid}`)}
                          className="w-8 h-8 rounded-full border-2 border-white overflow-hidden shadow-sm bg-stone-100 cursor-pointer hover:scale-110 hover:z-10 transition-all" 
                          title={m.displayName}
                        >
                          <img src={m.photoURL && m.photoURL !== "" ? m.photoURL : undefined} alt="" className="w-full h-full object-cover" />
                        </div>
                      ))}
                    </div>
                    <button 
                      onClick={() => setShowInviteModal(true)}
                      className="w-8 h-8 rounded-full border-2 border-dashed border-stone-200 flex items-center justify-center text-stone-400 hover:scale-110 active:scale-95 transition-all bg-white"
                    >
                      <Plus size={16} />
                    </button>
                  </div>
                  
                  <button 
                    onClick={handleAnalyzeMeetingTimes}
                    disabled={analyzingTimes}
                    className="flex items-center gap-2 px-3 py-1.5 bg-pink-50 text-pink-600 rounded-full text-[9px] font-black uppercase tracking-widest hover:bg-pink-100 transition-all disabled:opacity-50"
                  >
                    {analyzingTimes ? <Clock size={12} className="animate-spin" /> : <Sparkles size={12} />}
                    {analyzingTimes ? "분석 중..." : "AI 일정 및 시간 추천"}
                  </button>
                </div>

                {timeRecommendations.length > 0 && (
                  <motion.div 
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    className="mt-6 space-y-4 bg-pink-50/50 p-6 rounded-[2.5rem] border border-pink-100 shadow-inner"
                  >
                    <div className="flex items-center justify-between px-2">
                      <div className="flex items-center gap-2">
                        <Sparkles size={14} className="text-pink-500" />
                        <h4 className="text-[11px] font-black text-pink-500 uppercase tracking-widest">AI 추천 일정 리스트</h4>
                      </div>
                      <button onClick={() => setTimeRecommendations([])} className="p-1 hover:bg-pink-100 rounded-full transition-colors">
                        <X size={14} className="text-pink-400" />
                      </button>
                    </div>
                    
                    <div className="grid grid-cols-1 gap-2">
                      {timeRecommendations.map((rec, i) => (
                        <button 
                          key={i}
                          onClick={async () => {
                            setSchedule({ ...schedule, date: rec.date, selectedTime: rec.time });
                            await updateDoc(doc(db, 'schedules', id!), { 
                              date: rec.date,
                              selectedTime: rec.time 
                            });
                            setTimeRecommendations([]);
                          }}
                          className="w-full text-left p-4 bg-white rounded-2xl border border-transparent hover:border-pink-300 shadow-sm hover:shadow-md transition-all group flex items-start gap-4"
                        >
                          <div className="w-10 h-10 rounded-xl bg-pink-100 flex flex-col items-center justify-center text-pink-600 font-display italic">
                            <span className="text-[8px] font-black uppercase leading-none opacity-50">날짜</span>
                            <span className="text-sm font-black leading-none">{rec.date.split('-')[2]}</span>
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center justify-between mb-1">
                              <span className="text-xs font-bold text-stone-900">{rec.date}</span>
                              <span className="text-[9px] font-black px-2 py-0.5 bg-pink-50 text-pink-600 rounded-full uppercase tracking-widest">{rec.time}</span>
                            </div>
                            <p className="text-[10px] text-stone-400 leading-relaxed group-hover:text-stone-600 truncate">{rec.reason}</p>
                          </div>
                        </button>
                      ))}
                    </div>
                    <p className="text-[9px] text-center text-pink-400 font-bold uppercase tracking-widest">날짜를 클릭하면 바로 적용됩니다.</p>
                  </motion.div>
                )}

                <div className="flex flex-col gap-1">
                  <div className="text-stone-400 text-[10px] font-black uppercase tracking-widest flex items-center gap-2">
                    <span>날짜: {schedule.date}</span>
                    {schedule.selectedTime && (
                      <>
                        <div className="w-1 h-1 bg-stone-200 rounded-full" />
                        <span className="text-pink-500">시간: {schedule.selectedTime}</span>
                      </>
                    )}
                  </div>
                </div>
              </div>
              <div className="flex h-fit">
                <div 
                  className="group/date relative p-3 bg-stone-50 rounded-2xl border border-stone-100 hover:border-pink-200 transition-all cursor-pointer"
                  onClick={() => {
                    const input = document.getElementById('date-picker-input') as HTMLInputElement;
                    if (input) input.showPicker();
                  }}
                >
                  <input
                    id="date-picker-input"
                    type="date"
                    className="absolute inset-0 opacity-0 cursor-pointer"
                    value={schedule.date}
                    onChange={(e) => handleUpdateDate(e.target.value)}
                  />
                  <div className="flex flex-col items-center">
                    <span className="text-[8px] font-black text-stone-300 uppercase tracking-widest mb-0.5">나들이 날짜</span>
                    <span className="text-xs font-black text-stone-900">{format(new Date(schedule.date), 'MM.dd')}</span>
                  </div>
                </div>
              </div>
            </div>
          </header>



            <div className="space-y-3">
              <div className="flex items-center justify-between px-1">
                <label className="text-[10px] uppercase font-bold tracking-widest text-stone-400 flex items-center gap-2">
                  <MapPin size={10} /> 모이는 장소
                </label>
                <button 
                  onClick={() => setIsManualMP(!isManualMP)}
                  className="text-[9px] font-black uppercase text-pink-500 bg-pink-50 px-2 py-0.5 rounded"
                >
                  {isManualMP ? "검색으로 변경" : "직접 입력"}
                </button>
              </div>

              {isManualMP ? (
                <div className="flex gap-2">
                  <input 
                    type="text"
                    value={manualMeetingPoint}
                    onChange={(e) => setManualMeetingPoint(e.target.value)}
                    placeholder="모일 장소 이름을 입력하세요"
                    className="flex-1 bg-stone-50 border border-stone-100 rounded-2xl py-3 px-4 text-sm font-bold focus:ring-2 focus:ring-pink-500 outline-none"
                  />
                  <button 
                    onClick={handleManualMeetingPoint}
                    className="px-4 bg-stone-900 text-white rounded-2xl text-[10px] font-black uppercase tracking-widest shadow-sm"
                  >
                    확인
                  </button>
                </div>
              ) : (
                !schedule.meetingPoint || showMeetingPointSearch ? (
                  <div id="meeting-point-search" className="gmp-search-theme h-12" />
                ) : (
                  <div className="p-4 bg-indigo-50 border border-indigo-100 rounded-2xl flex items-center justify-between shadow-sm">
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-lg bg-indigo-600 flex items-center justify-center text-white shadow-md">
                        <Sparkles size={16} />
                      </div>
                      <div>
                        <p className="text-sm font-bold text-stone-900">{schedule.meetingPoint.name}</p>
                        <p className="text-[10px] text-stone-400">{schedule.meetingPoint.address}</p>
                      </div>
                    </div>
                    <button 
                      onClick={() => setShowMeetingPointSearch(true)}
                      className="text-[10px] font-black uppercase text-indigo-500 hover:text-indigo-700"
                    >
                      변경
                    </button>
                  </div>
                )
              )}
            </div>

            <div className="space-y-3">
              <div className="flex items-center justify-between px-1">
                <label className="text-[10px] uppercase font-bold tracking-widest text-stone-400 flex items-center gap-2">
                  <Plus size={10} /> 방문할 장소 추가
                </label>
                <button 
                  onClick={() => setShowManualPlaceInput(!showManualPlaceInput)}
                  className="text-[9px] font-black uppercase text-indigo-500 bg-indigo-50 px-2 py-0.5 rounded"
                >
                  {showManualPlaceInput ? "검색으로 변경" : "직접 입력"}
                </button>
              </div>

              {showManualPlaceInput ? (
                <div className="flex gap-2">
                  <input 
                    type="text"
                    value={manualPlaceName}
                    onChange={(e) => setManualPlaceName(e.target.value)}
                    placeholder="장소 이름을 입력하세요"
                    className="flex-1 bg-stone-50 border border-stone-100 rounded-2xl py-3 px-4 text-sm font-bold focus:ring-2 focus:ring-indigo-500 outline-none"
                  />
                  <button 
                    onClick={handleAddManualPlace}
                    className="px-4 bg-stone-900 text-white rounded-2xl text-[10px] font-black uppercase tracking-widest shadow-sm"
                  >
                    추가
                  </button>
                </div>
              ) : (
                <div id="search-container" className="gmp-search-theme h-12" />
              )}
            </div>

            <div className="flex gap-2 p-1 bg-stone-100 rounded-2xl">
              <button
                onClick={() => changeTravelMode(TravelMode.WALKING)}
                className={cn(
                  "flex-1 py-2 text-[10px] font-bold uppercase tracking-wider rounded-xl transition-all",
                  schedule.travelMode === TravelMode.WALKING 
                    ? "bg-white text-stone-900 shadow-sm" 
                    : "text-stone-400 hover:text-stone-600"
                )}
              >
                도보
              </button>
              <button
                onClick={() => changeTravelMode(TravelMode.TRANSIT)}
                className={cn(
                  "flex-1 py-2 text-[10px] font-bold uppercase tracking-wider rounded-xl transition-all",
                  schedule.travelMode === TravelMode.TRANSIT 
                    ? "bg-white text-stone-900 shadow-sm" 
                    : "text-stone-400 hover:text-stone-600"
                )}
              >
                대중교통
              </button>
              <button
                onClick={() => changeTravelMode(TravelMode.DRIVING)}
                className={cn(
                  "flex-1 py-2 text-[10px] font-bold uppercase tracking-wider rounded-xl transition-all",
                  schedule.travelMode === TravelMode.DRIVING 
                    ? "bg-white text-stone-900 shadow-sm" 
                    : "text-stone-400 hover:text-stone-600"
                )}
              >
                자동차
              </button>
            </div>
          </div>

          <div className="space-y-6">
            <div className="flex items-center justify-between">
               <h3 className="text-xs uppercase font-bold tracking-widest text-stone-400">방문 순서 <span className="text-[9px] font-normal lowercase">(드래그하여 변경)</span></h3>
               <button 
                onClick={handleOptimize}
                disabled={optimizing || schedule.places.length < 2}
                className={cn(
                  "flex items-center gap-2 px-4 py-2 rounded-full text-xs font-bold transition-all",
                  optimizing ? "bg-stone-100 text-stone-400 cursor-not-allowed" : "bg-stone-900 text-stone-50 hover:shadow-lg shadow-stone-200"
                )}
               >
                 {optimizing ? <Clock size={14} className="animate-spin" /> : <Wand2 size={14} />}
                 {optimizing ? "AI 분석 중..." : "AI 동선 최적화"}
               </button>
            </div>

            <Reorder.Group axis="y" values={orderedPlaces} onReorder={handleReorder} className="space-y-0">
              {orderedPlaces.map((place, idx) => (
                <div key={`${place.placeId}-${idx}`}>
                  <Reorder.Item
                    value={place}
                    className="group relative flex items-center gap-4 bg-white p-4 rounded-2xl border border-stone-100 hover:border-indigo-200 transition-all hover:shadow-sm active:scale-[0.98] cursor-grab active:cursor-grabbing z-10 mb-2 mt-2"
                  >
                    <div className="flex flex-col items-center gap-1">
                      <div className={cn(
                        "w-7 h-7 rounded-full text-[12px] font-bold flex items-center justify-center transition-colors shadow-sm",
                        schedule.optimizedOrder.length > 0 ? "bg-indigo-600 text-white" : "bg-stone-900 text-stone-50"
                      )}>
                        {idx + 1}
                      </div>
                    </div>
                    
                    <div className="flex-1 space-y-0.5 overflow-hidden">
                      <p className="font-semibold text-sm truncate">{place.name}</p>
                      <p className="text-[10px] text-stone-400 truncate">{place.address}</p>
                    </div>

                    <div className="flex items-center gap-2">
                      <button 
                        onClick={(e) => { e.stopPropagation(); removePlace(currentOrder[idx]); }}
                        className="opacity-0 group-hover:opacity-100 p-2 hover:bg-red-50 hover:text-red-500 rounded-lg transition-all text-stone-300"
                      >
                        <Trash2 size={16} />
                      </button>
                      <GripVertical size={18} className="text-stone-300 group-hover:text-stone-400" />
                    </div>
                  </Reorder.Item>

                  {/* Transit Segment Info */}
                  {idx < orderedPlaces.length - 1 && (
                    <div className="px-6 py-2 relative">
                      <div className="absolute left-[26px] top-0 bottom-0 w-0.5 bg-stone-100 -z-10" />
                      <TransitSegmentInfo 
                        segment={schedule.routeSegments?.find(s => 
                          s.fromPlaceId === place.placeId && 
                          s.toPlaceId === orderedPlaces[idx+1].placeId
                        ) || null} 
                        travelMode={schedule.travelMode}
                      />
                    </div>
                  )}
                </div>
              ))}
            </Reorder.Group>

            {schedule.optimizationSummary && (
              <motion.div 
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className="p-4 bg-indigo-50/50 rounded-2xl border border-indigo-100/50 space-y-2"
              >
                <div className="flex items-center gap-2 text-indigo-700 text-[10px] font-bold uppercase tracking-widest">
                  <Sparkles size={12} /> 동선 전략
                </div>
                <p className="text-[11px] text-indigo-900/70 leading-relaxed italic">"{schedule.optimizationSummary}"</p>
              </motion.div>
            )}

            {recommendation && (
              <motion.div 
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className="p-4 bg-emerald-50/50 rounded-2xl border border-emerald-100/50 space-y-2"
              >
                <div className="flex items-center gap-2 text-emerald-700 text-[10px] font-bold uppercase tracking-widest">
                  <TrendingUp size={12} /> AI 추천 장소
                </div>
                <p className="text-[11px] text-emerald-900/70 leading-relaxed">"{recommendation}"</p>
              </motion.div>
            )}
          </div>
        </div>
      
      {/* Memo Edit Modal */}
      <AnimatePresence>
        {showMemoEdit && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-stone-900/60 backdrop-blur-sm z-[110] flex items-center justify-center p-6"
            onClick={() => setShowMemoEdit(false)}
          >
            <motion.div 
              initial={{ scale: 0.9, opacity: 0, y: 20 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.9, opacity: 0, y: 20 }}
              className="bg-white w-full max-w-sm rounded-[3rem] p-8 shadow-2xl space-y-6"
              onClick={e => e.stopPropagation()}
            >
              <div className="space-y-1">
                <h3 className="text-xl font-display font-black italic text-stone-900">메모 및 나들이 기억</h3>
                <p className="text-[10px] font-bold text-stone-400 uppercase tracking-widest">오늘의 나들이에 대한 기록을 남겨보세요</p>
              </div>

              <textarea 
                value={editMemoText}
                onChange={(e) => setEditMemoText(e.target.value)}
                placeholder="어떤 나들이인가요? 친구들에게 보여줄 메모를 적어보세요."
                className="w-full h-40 bg-stone-50 border border-stone-100 rounded-2xl p-4 text-sm font-bold focus:ring-2 focus:ring-pink-500 outline-none resize-none"
              />

              <div className="flex gap-2">
                <button 
                  onClick={handleUpdateMemo}
                  className="flex-1 py-4 bg-stone-900 text-white rounded-[2rem] text-xs font-black uppercase tracking-widest shadow-xl active:scale-95 transition-all"
                >
                  기록하기
                </button>
                <button 
                  onClick={() => setShowMemoEdit(false)}
                  className="px-6 py-4 bg-stone-50 text-stone-400 rounded-[2rem] text-xs font-black uppercase tracking-widest"
                >
                  취소
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Invite Modal */}
      <AnimatePresence>
        {showInviteModal && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-stone-900/60 backdrop-blur-sm z-[100] flex items-center justify-center p-6"
            onClick={() => setShowInviteModal(false)}
          >
            <motion.div 
              initial={{ scale: 0.9, opacity: 0, y: 20 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.9, opacity: 0, y: 20 }}
              className="bg-white w-full max-w-sm rounded-[3rem] overflow-hidden shadow-2xl"
              onClick={e => e.stopPropagation()}
            >
              <div className="p-8 space-y-6">
                <div className="flex items-center justify-between">
                  <div className="space-y-1">
                    <h3 className="text-xl font-display font-black italic text-stone-900">친구 초대</h3>
                    <p className="text-[10px] font-bold text-stone-400 uppercase tracking-widest">참여할 여행자를 선택하세요</p>
                  </div>
                  <button onClick={() => setShowInviteModal(false)} className="p-2 hover:bg-stone-50 rounded-full transition-colors">
                    <X size={20} className="text-stone-400" />
                  </button>
                </div>

                <div className="space-y-2 max-h-80 overflow-y-auto pr-2 scrollbar-hide">
                  {friends.map(friend => {
                    const isMember = schedule.members.includes(friend.uid);
                    return (
                      <div key={friend.uid} className="flex items-center justify-between p-4 bg-stone-50 rounded-2xl border border-stone-100">
                        <div className="flex items-center gap-3 cursor-pointer" onClick={() => { setShowInviteModal(false); navigate(`/profile/${friend.uid}`); }}>
                          <img src={friend.photoURL || undefined} alt="" className="w-10 h-10 rounded-full border border-stone-200" />
                          <div>
                            <p className="text-sm font-bold text-stone-900">{friend.displayName}</p>
                          </div>
                        </div>
                        <button 
                          onClick={() => inviteFriend(friend.uid)}
                          disabled={isMember}
                          className={cn(
                            "px-4 py-1.5 rounded-full text-[10px] font-black uppercase tracking-widest transition-all",
                            isMember ? "bg-stone-200 text-stone-400" : "bg-pink-500 text-white shadow-lg shadow-pink-100"
                          )}
                        >
                          {isMember ? '참여 중' : '초대'}
                        </button>
                      </div>
                    );
                  })}
                  {friends.length === 0 && (
                    <div className="text-center py-10 space-y-2 opacity-40">
                      <Users size={32} className="mx-auto" />
                      <p className="text-xs font-bold uppercase tracking-widest">초대할 친구가 없습니다.</p>
                    </div>
                  )}
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Floating Chat Button */}
      <motion.button
        whileHover={{ scale: 1.05 }}
        whileTap={{ scale: 0.95 }}
        onClick={() => setShowChat(true)}
        className="fixed bottom-24 right-6 w-14 h-14 bg-stone-900 text-white rounded-full shadow-2xl flex items-center justify-center z-50 hover:bg-stone-800 transition-all"
      >
        <MessageSquare size={24} />
        {/* Simple Notification Dot placeholder */}
        <div className="absolute top-0 right-0 w-4 h-4 bg-pink-500 rounded-full border-2 border-white" />
      </motion.button>

      {/* Chat Drawer/Overlay */}
      <AnimatePresence>
        {showChat && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-stone-900/40 backdrop-blur-sm z-[200] flex items-end justify-center sm:items-center sm:p-6"
            onClick={() => setShowChat(false)}
          >
            <motion.div
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              transition={{ type: 'spring', damping: 25, stiffness: 300 }}
              className="bg-white w-full h-[80vh] sm:max-w-md sm:h-[600px] sm:rounded-[3rem] shadow-2xl overflow-hidden"
              onClick={e => e.stopPropagation()}
            >
              <div className="h-full relative">
                <button 
                  onClick={() => setShowChat(false)}
                  className="absolute top-4 right-4 z-[210] p-2 bg-black/10 hover:bg-black/20 rounded-full text-white transition-colors"
                >
                  <X size={20} />
                </button>
                <ScheduleChat scheduleId={id!} onClose={() => setShowChat(false)} />
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <style>{`
        .gmp-search-theme {
          width: 100%;
          border-radius: 12px;
          --gmpx-place-autocomplete-container-background: #f5f5f4;
          --gmpx-place-autocomplete-container-border: 1px solid #e5e5e5;
          --gmpx-place-autocomplete-container-border-radius: 16px;
          --gmpx-place-autocomplete-container-padding: 8px 12px;
        }
        gmp-place-autocomplete-element {
          width: 100% !important;
        }
      `}</style>
    </div>
  );
}
