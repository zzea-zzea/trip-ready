/* 준비앱 — 기본 데이터 (공개 템플릿)
   · 여행 기간(TRIP_START · TRIP_END)
   · 기본 카테고리(CATS_DEFAULT) · 예전 카테고리 id 호환표(LEGACY_CAT)
   · 기본 준비물 목록(ITEMS) · 기본 할 일 목록(TODOS)
   화면 코드(app.js)는 여기의 값을 읽어 쓴다.

   ⚠ 이 파일은 공개되는 기본 템플릿이다.
   예약번호·계정 아이디·연락처·진료·약물 같은 개인 정보는 절대 넣지 않는다.
   사용자가 체크·수정·추가한 내용은 브라우저 localStorage 에만 저장된다. */

var TRIP_START = new Date(2026, 11, 8);
var TRIP_END = new Date(2026, 11, 11, 23, 59, 59);

/* ---------- categories ---------- */
var CATS_DEFAULT = [
  {id:'docs',    name:'서류'},
  {id:'money',   name:'돈·카드'},
  {id:'tech',    name:'전자기기'},
  {id:'clothes', name:'의류'},
  {id:'wash',    name:'세면·미용'},
  {id:'med',     name:'약·건강'},
  {id:'luggage', name:'가방·수납'},
  {id:'life',    name:'생활용품'}
];
var LEGACY_CAT = {
  pay:'money', bag:'luggage', sun:'life', acc:'med',
  gmxc5vfpmdi:'wash', gmxc5raa8q7:'wash', gmxc5xv39y6:'tech',
  gmxc5yja0wy:'clothes', gmxc5z2315b:'med',
  need:'', custom:''
};

/* ---------- items ---------- */
var ITEMS = [
  /* 서류 */
  {id:'passport',        cat:'docs', name:'여권 원본',                bag:'cabin', ess:1, day:1, note:'예약 확인서와 함께'},
  {id:'passport-copy',   cat:'docs', name:'여권 사본',                bag:'cabin', ess:1, day:1, note:'종이 사본 별도 보관'},
  {id:'passport-holder', cat:'docs', name:'여권지갑 (도난방지 지갑)',  bag:'cabin', note:'여권·카드 안전 보관'},
  {id:'docs',            cat:'docs', name:'신분증',                  bag:'cabin', ess:1, day:1},
  {id:'vouchers',        cat:'docs', name:'바우처 캡처',              bag:'cabin', ess:1, day:1, note:'오프라인 저장용'},
  {id:'insurance',       cat:'docs', name:'여행자보험 증서',          bag:'cabin', ess:1, note:'보험사 앱에 저장'},
  {id:'emergency-contacts', cat:'docs', name:'긴급연락처',            bag:'cabin', note:'보험사·영사관 번호'},

  /* 돈·카드 */
  {id:'card-travel', cat:'money', name:'트래블카드',   bag:'cabin', ess:1, day:1},
  {id:'card-toss',   cat:'money', name:'토스뱅크카드', bag:'cabin', ess:1, day:1},
  {id:'cash-jpy',    cat:'money', name:'엔화지갑',     bag:'cabin', ess:1, day:1},
  {id:'cash-krw',    cat:'money', name:'원화 현금',    bag:'cabin', note:'비상용 소액 현금'},
  {id:'coin-wallet', cat:'money', name:'동전지갑',     bag:'cabin', note:'동전 보관'},
  {id:'coin-100',    cat:'money', name:'100엔 동전',   bag:'cabin', note:'숙소 코인로커 대비'},

  /* 전자기기 */
  {id:'battery',  cat:'tech', name:'보조배터리',           bag:'cabin', ess:1, day:1, note:'보조배터리는 기내만'},
  {id:'charger',  cat:'tech', name:'충전선',               bag:'checked', ess:1, day:1, note:'휴대폰·워치 충전'},
  {id:'multitap', cat:'tech', name:'소형 멀티탭',          bag:'checked', note:'콘센트 부족 대비'},
  {id:'plug',     cat:'tech', name:'돼지코 (110V 어댑터)', bag:'checked', buy:'다이소'},
  {id:'phones',   cat:'tech', name:'유선/무선 이어폰',     bag:'cabin', day:1},
  {id:'fan',      cat:'tech', name:'미니선풍기',           bag:'cabin', note:'배터리 내장형이면 기내 · 건전지식이면 위탁'},
  {id:'hairiron', cat:'tech', name:'고데기',               bag:'checked', note:'110V 확인 · 무선 배터리 일체형은 반입 금지'},

  /* 의류 */
  {id:'underwear', cat:'clothes', name:'속옷', bag:'checked', ess:1, from:'clothes', note:'3박 4일 + 여분'},
  {id:'socks',     cat:'clothes', name:'양말', bag:'checked', ess:1, from:'clothes', note:'3박 4일 + 여분'},
  {id:'sleepwear', cat:'clothes', name:'잠옷', bag:'checked', from:'clothes'},
  {id:'outerwear', cat:'clothes', name:'얇은 겉옷', bag:'checked', from:'outerwear', note:'아침 쌀쌀할 때'},
  {id:'scarf',     cat:'clothes', name:'목도리',    bag:'checked', from:'outerwear', note:'아침 쌀쌀할 때'},
  {id:'sneakers',  cat:'clothes', name:'운동화',    bag:'checked', from:'outerwear', note:'젖어도 되는 신발'},
  {id:'hat',       cat:'clothes', name:'모자',      bag:'both'},
  {id:'gloves',    cat:'clothes', name:'장갑',      bag:'checked', note:'아침 쌀쌀할 때'},
  {id:'slippers',  cat:'clothes', name:'슬리퍼',    bag:'checked', note:'숙소 실내용'},
  {id:'sunglasses',cat:'clothes', name:'선글라스',  bag:'both'},
  {id:'watch',     cat:'clothes', name:'시계',      bag:'both'},
  {id:'ring',      cat:'clothes', name:'반지',      bag:'both'},

  /* 세면·미용 */
  {id:'tooth',       cat:'wash', name:'칫솔', bag:'checked', ess:1},
  {id:'toothpaste',  cat:'wash', name:'치약', bag:'checked', ess:1},
  {id:'towel-main',  cat:'wash', name:'수건',      bag:'checked', from:'towel', note:'개인 수건'},
  {id:'hygiene-bag', cat:'wash', name:'3단 위생백', bag:'checked', from:'towel'},
  {id:'shampoo',     cat:'wash', name:'샴푸',      bag:'checked', from:'toiletries'},
  {id:'conditioner', cat:'wash', name:'린스',      bag:'checked', from:'toiletries'},
  {id:'bodywash',    cat:'wash', name:'바디워시',  bag:'checked', from:'toiletries'},
  {id:'showerball',  cat:'wash', name:'샤워볼',    bag:'checked', from:'toiletries'},
  {id:'cleansing',   cat:'wash', name:'클렌징폼',  bag:'checked', from:'skincare'},
  {id:'skincare-base', cat:'wash', name:'기초화장품', bag:'checked', from:'skincare'},
  {id:'sunscreen',   cat:'wash', name:'선크림',    bag:'checked', from:'skincare'},
  {id:'hair-tie',    cat:'wash', name:'머리끈',    bag:'checked', from:'hair-ties'},
  {id:'hair-clip',   cat:'wash', name:'집게핀',    bag:'checked', from:'hair-ties'},
  {id:'comb',        cat:'wash', name:'빗',        bag:'checked', from:'hair-ties'},
  {id:'cotton-swab', cat:'wash', name:'면봉',      bag:'checked', from:'hygiene-extra'},
  {id:'feminine',    cat:'wash', name:'생리용품',  bag:'checked', from:'hygiene-extra'},
  {id:'floss',       cat:'wash', name:'치실',      bag:'checked', from:'hygiene-extra'},
  {id:'pantyliner',  cat:'wash', name:'팬티라이너', bag:'checked'},
  {id:'lipbalm',     cat:'wash', name:'립밤',      bag:'cabin', from:'lip-hand', note:'겨울 건조함 대비 기내 휴대'},
  {id:'handcream',   cat:'wash', name:'핸드크림',  bag:'cabin', from:'lip-hand'},
  {id:'lotion',      cat:'wash', name:'바르는 제품 (소분)', bag:'cabin', note:'기내 100ml 이하'},
  {id:'glasses',     cat:'wash', name:'안경',      bag:'cabin', from:'glasses-lens'},
  {id:'contacts',    cat:'wash', name:'렌즈',      bag:'cabin', from:'glasses-lens'},
  {id:'eye-drops',   cat:'wash', name:'인공눈물',  bag:'cabin', from:'glasses-lens'},
  {id:'shower-filter', cat:'wash', name:'샤워필터', bag:'checked'},

  /* 약·건강 */
  {id:'firstaid',      cat:'med', name:'상비약',     bag:'checked', ess:1, note:'지사제·소화제·해열제'},
  {id:'ointment',      cat:'med', name:'스테로이드 연고', bag:'checked'},
  {id:'blister',       cat:'med', name:'물집 밴드', bag:'checked', note:'매일 만보 이상 도보'},
  {id:'foot-patch',    cat:'med', name:'휴족시간',  bag:'checked', note:'저녁에 붙이기'},
  {id:'alcohol-swab',  cat:'med', name:'알코올 스왑', bag:'checked', note:'상처 소독용'},

  /* 가방·수납 */
  {id:'coolbag',     cat:'luggage', name:'보냉백', bag:'cabin', buy:'다이소', note:'보냉이 필요한 물품용'},
  {id:'icepack',     cat:'luggage', name:'아이스팩', bag:'checked', note:'보냉 유지 · 출국 땐 캐리어'},
  {id:'ziplock',     cat:'luggage', name:'지퍼백 1L', bag:'both', note:'기내 액체·면세 영수증 보관'},
  {id:'foldbag',     cat:'luggage', name:'접이식 보조가방', bag:'checked', from:'foldbag'},
  {id:'shopping-bag',cat:'luggage', name:'장바구니', bag:'checked', from:'foldbag'},
  {id:'scale',       cat:'luggage', name:'휴대용 수하물 저울', bag:'checked', note:'항공사 위탁 무게 기준 확인'},
  {id:'crossbag',    cat:'luggage', name:'미니 크로스백', bag:'cabin', note:'현지 데일리백'},
  {id:'luggage-lock',cat:'luggage', name:'캐리어락 (자물쇠)', bag:'checked', note:'캐리어 잠금용'},
  {id:'vacbag',      cat:'luggage', name:'압축백', bag:'checked', note:'의류 부피 줄이기'},
  {id:'plastic-bag', cat:'luggage', name:'작은 비닐봉지', bag:'both', note:'일본 길거리 쓰레기통 부족 대비'},
  {id:'laundry-bag', cat:'luggage', name:'빨래주머니', bag:'checked', note:'입은 옷·새 옷 분리'},
  {id:'nametag',     cat:'luggage', name:'캐리어 네임택', bag:'checked', note:'수하물 찾기'},
  {id:'luggage-ribbon', cat:'luggage', name:'캐리어 리본', bag:'checked', note:'외관 사진 1장'},
  {id:'cushion-wrap',cat:'luggage', name:'완충재 (뽁뽁이·수건)', bag:'checked', note:'아이스팩이 물품에 직접 닿지 않게'},

  /* 생활용품 */
  {id:'parasol',     cat:'life', name:'우양산', bag:'checked'},
  {id:'wipes',       cat:'life', name:'물티슈', bag:'both', from:'wipes'},
  {id:'tissue',      cat:'life', name:'휴대용 휴지', bag:'both', from:'wipes'},
  {id:'handkerchief',cat:'life', name:'손수건', bag:'cabin', note:'화장실 핸드드라이어 없는 곳 대비'},
  {id:'cigarettes',  cat:'life', name:'담배', bag:'both', note:'기내·위탁 가능 · 두 종류 함께면 한 종류만 면세 (200개비)'},
  {id:'lil-device',  cat:'life', name:'릴 (전자담배 기기)', bag:'cabin', note:'반드시 기내 휴대 (위탁 금지 · 기내 충전/사용 금지)'},
  {id:'lil-cartridge',cat:'life', name:'릴 카트리지', bag:'both', note:'기내·위탁 가능 · 담배와 함께면 한 종류만 면세 (200개비)'},
  {id:'mask',        cat:'life', name:'마스크', bag:'both', note:'기내용 + 여분'},
  {id:'earplug',     cat:'life', name:'이어플러그', bag:'cabin', from:'sleep-kit', note:'기내 수면용'},
  {id:'neckpillow',  cat:'life', name:'목베개', bag:'cabin', from:'sleep-kit'},
  {id:'eyemask',     cat:'life', name:'안대', bag:'cabin', from:'sleep-kit'},
  {id:'shoe-dryer',  cat:'life', name:'여행화 건조기', bag:'checked', note:'비 예보 대비'}
];

/* ---------- todos ---------- */
var TODOS = [
  /* 출발 전 */
  {id:'visit-japan',   g:'before', name:'비짓재팬웹 등록 + QR 저장',        note:'입국심사·세관 QR 캡처 · 오프라인에서도 열리게'},
  {id:'eastar',        g:'before', name:'항공사 사전 체크인 · 좌석 지정',   note:'출발 24시간 전부터 · 2명 자리 붙여서'},
  {id:'esim',          g:'before', name:'eSIM 설치',                       note:'출국 전 설치'},
  {id:'smartpass',     g:'before', name:'스마트패스 등록',                  note:'공항 앱에서 여권·얼굴 등록'},
  {id:'tax-jtax',      g:'before', name:'J-TaxRefund 여권 인증',            note:'일본 첫 면세 구매 후 5~10분 뒤 인증'},
  {id:'tax-gblue',     g:'before', name:'Global Blue 가입 + 여권·환급카드 등록', note:'백화점·난바CITY·요도바시'},
  {id:'tax-jprefund',  g:'before', name:'JPrefund 가입 + 여권·환급카드 등록',   note:'3COINS·파르코 등'},
  {id:'tax-pievat',    g:'before', name:'PIE VAT 가입 + 여권·환급카드 등록',    note:'PIE VAT 매장'},
  {id:'hotel-confirm', g:'before', name:'숙소 예약 최종 확인',               note:'숙소명·주소·체크인 시간 저장'},
  {id:'hotel-checkin', g:'before', name:'숙소 사전 온라인 체크인',           dt:'2026-12-08T12:00', note:'여권 사본 업로드'},
  {id:'suica',         g:'before', name:'애플지갑에 Suica 추가 + 충전',       note:'교통카드 충전'},
  {id:'cash-exchange', g:'before', name:'엔화 현금 환전',                    note:'현금만 받는 곳 있음'},
  {id:'rain-gear',     g:'before', name:'우산·방수 준비',                    note:'비 예보 대비'},
  {id:'insurance-doc', g:'before', name:'여행자보험 증권 저장',              note:'보험사 앱에서 캡처'},
  {id:'home-departure',g:'before', name:'집 출발 직전 확인 — 여권·지갑·폰·보조배터리 소지', note:'현관 나서기 전 한 번 더'},
  {id:'home-safety',   g:'before', name:'문단속 · 가스 · 전원 확인',         note:'나가기 전 마지막 점검'},

  /* 여행 중 */
  {id:'esim-switch',   g:'trip', name:'일본 도착 후 eSIM 전환 · 데이터 켜기', dt:'2026-12-08', note:'로밍 꺼짐 확인'},
  {id:'isari',         g:'trip', name:'예약 변경·취소 마감 확인',            dt:'2026-12-09T00:00', note:'마감 지나면 취소 수수료'},
  {id:'isari-coupon',  g:'trip', name:'예약 — 결제할 때 쿠폰 제시',           dt:'2026-12-09T18:00', note:'2시간제'},
  {id:'donki-passport',g:'trip', name:'면세 쇼핑은 여권 필요',               dt:'2026-12-08T19:45', note:'매장에서 여권 제시'},

  /* 귀국 전 */
  {id:'fridge-check',  g:'back', name:'체크아웃 때 냉장고 확인',             dt:'2026-12-11T10:00', note:'남긴 물건 없는지'},
  {id:'luggage-weight',g:'back', name:'캐리어 무게 확인',                    note:'위탁 무게 기준 · 휴대용 저울로'},
  {id:'pack-taxfree',  g:'back', name:'면세품 · 구매품 패킹',                 note:'영수증·포장 그대로'},
  {id:'liquid-check',  g:'back', name:'액체류 위탁 분리',                    note:'기내 100ml 초과는 캐리어로'},
  {id:'room-sweep',    g:'back', name:'체크아웃 전 숙소 분실물·방 비우기 확인', dt:'2026-12-11T10:00', note:'콘센트·충전기·어댑터·옷장·욕실·금고 + 수건'},

  /* 귀국 후 */
  {id:'settle-song',   g:'after', name:'동행과 공동 경비 정산',              note:'개인 결제분 제외'},
  {id:'expense-log',   g:'after', name:'카드 · 현금 지출 정리',              note:'가계부 마감'},
  {id:'tax-refund-check', g:'after', name:'면세 환급 입금 확인',             note:'PIE VAT · Global Blue · JPrefund'},
  {id:'laundry',       g:'after', name:'세탁 · 짐 정리',                     note:'여행 가방 비우기'}
];
