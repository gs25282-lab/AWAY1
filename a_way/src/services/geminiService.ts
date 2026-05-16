import { GoogleGenAI, Type } from "@google/genai";
import { Place, TravelMode } from "../types";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY || '' });

export async function optimizeRoute(
  places: Place[],
  travelMode: TravelMode,
  date: string
): Promise<{ 
  optimizedOrder: number[]; 
  summary: string;
  routeSegments?: any[];
}> {
  if (places.length <= 1) return { optimizedOrder: places.map((_, i) => i), summary: "Not enough places to optimize." };

  const prompt = `
    당신은 전문 여행 경로 최적화 및 대중교통 안내 AI입니다. 하루 동안 방문할 장소 목록이 주어집니다.
    ${travelMode} 이동 수단을 기준으로 최적의 방문 순서를 제안하세요.
    날짜: ${date}
    
    장소 목록:
    ${places.map((p, i) => `${i}. ${p.name} (위도: ${p.lat}, 경도: ${p.lng}, 주소: ${p.address})`).join('\n')}
    
    제약 조건:
    - 전체 이동 시간을 최소화하세요.
    - 리스트의 첫 번째 장소가 명확한 시작점이라면 유지하되, 더 나은 시작점이 있다면 변경하세요.
    
    **대중교통(TRANSIT) 상세 정보 생성 가이드:**
    이동 수단이 TRANSIT인 경우, 각 방문지 사이의 이동에 대해 다음 정보를 실감나게 시뮬레이션하여 생성하세요:
    - 버스 번호 또는 지하철 노선명
    - 총 소요 시간 (분)
    - 버스/지하철 도착 예정 시간 (몇 분 후 도착)
    - 최소 2가지 이상의 경로 옵션 제공
    - 환승이 필요한 경우 환승 지점과 수단 명시
    
    결과값은 JSON 형식으로 반환하세요.
  `;

  try {
    const response = await ai.models.generateContent({
      model: "gemini-3-flash-preview",
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            optimizedOrder: {
              type: Type.ARRAY,
              items: { type: Type.INTEGER },
              description: "최적화된 순서의 인덱스 배열"
            },
            summary: {
              type: Type.STRING,
              description: "최적화 전략에 대한 짧은 요약 (한국어)"
            },
            routeSegments: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  fromPlaceId: { type: Type.STRING },
                  toPlaceId: { type: Type.STRING },
                  travelMode: { type: Type.STRING },
                  options: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        id: { type: Type.STRING },
                        totalDuration: { type: Type.NUMBER },
                        departureTime: { type: Type.STRING, description: "예: '5분 후 도착'" },
                        steps: {
                          type: Type.ARRAY,
                          items: {
                            type: Type.OBJECT,
                            properties: {
                              type: { type: Type.STRING, enum: ["BUS", "SUBWAY", "WALK"] },
                              lineName: { type: Type.STRING, description: "예: '143', '2호선'" },
                              instruction: { type: Type.STRING, description: "예: '강남역 방향으로 승차'" },
                              durationMinutes: { type: Type.NUMBER }
                            },
                            required: ["type", "instruction", "durationMinutes"]
                          }
                        }
                      },
                      required: ["id", "totalDuration", "steps"]
                    }
                  }
                },
                required: ["fromPlaceId", "toPlaceId", "travelMode", "options"]
              }
            }
          },
          required: ["optimizedOrder", "summary"]
        }
      }
    });

    const result = JSON.parse(response.text);
    return result;
  } catch (error) {
    console.error("Gemini optimization error:", error);
    return { optimizedOrder: places.map((_, i) => i), summary: "최적화 중 오류가 발생하여 기본 순서를 사용합니다." };
  }
}

export async function recommendMeetingTime(
  membersAvailability: Array<{ name: string, availability: Record<string, any> }>
): Promise<{
  recommendations: Array<{ date: string, time: string, reason: string }>;
}> {
  const prompt = `
    그룹 멤버들의 나들이 가능한 시간을 분석하여 최적의 모임 날짜와 시간을 추천해주세요.
    
    멤버별 가능 시간 데이터:
    ${JSON.stringify(membersAvailability, null, 2)}
    
    가이드라인:
    - 모든 멤버가 'available' 상태이고 시간이 겹치는 날짜를 우선순위로 두세요.
    - 'unavailable'로 표시된 날짜는 무조건 제외하세요.
    - 가능한 전 일정을 검토하여 최대한 많은(최대 10개) 추천 일정을 반환하세요.
    - 가능한 시간이 겹치지 않더라도, 최대한 많은 멤버가 모일 수 있는 대안을 제시할 수도 있습니다.
    - 한국어로 친절하게 추천 이유를 설명해주세요.
    - 장소를 추천할 필요는 없으며, 날짜와 시간대 추천에 집중하세요.
    
    결과값은 JSON 형식으로 반환하세요.
  `;

  try {
    const response = await ai.models.generateContent({
      model: "gemini-3-flash-preview",
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            recommendations: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  date: { type: Type.STRING, description: "YYYY-MM-DD 형식" },
                  time: { type: Type.STRING, description: "예: 14:00 - 18:00" },
                  reason: { type: Type.STRING, description: "추천 이유 (한국어)" }
                },
                required: ["date", "time", "reason"]
              }
            }
          },
          required: ["recommendations"]
        }
      }
    });

    return JSON.parse(response.text);
  } catch (error) {
    console.error("Gemini meeting time error:", error);
    return { recommendations: [] };
  }
}

export async function getSmartRecommendation(
  places: Place[],
  travelMode: TravelMode
): Promise<string> {
  const prompt = `
    현재 방문 예정인 장소들: ${places.map(p => p.name).join(', ')}. 
    이동 수단: ${travelMode}.
    
    이 경로 근처에 추천할 만한 추가 장소가 있을까요? 
    지리적으로나 테마상 현재 경로에 잘 어울리는 장소 하나를 추천하고 그 이유를 한국어로 짧게 설명해주세요.
  `;

  try {
    const response = await ai.models.generateContent({
      model: "gemini-3-flash-preview",
      contents: prompt,
    });
    return response.text || "현재 추천할 만한 장소가 없습니다.";
  } catch (error) {
    console.error("Gemini recommendation error:", error);
    return "추천 정보를 가져오는 중 오류가 발생했습니다.";
  }
}
