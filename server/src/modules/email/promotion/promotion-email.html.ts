// 홍보 메일 본문. 이미지는 front/public/assets/email/promotion에서 제공한다.
// {{ASSETS}}, {{GREETING}}은 renderPromotionEmail이 채운다.
export const PROMOTION_EMAIL_HTML = `<!DOCTYPE html>
<html lang="ko" xmlns="http://www.w3.org/1999/xhtml" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="X-UA-Compatible" content="IE=edge">
<meta name="x-apple-disable-message-reformatting">
<meta name="color-scheme" content="light dark">
<meta name="supported-color-schemes" content="light dark">
<title>세모챌 행사 홍보·운영 지원 안내</title>
<!--[if mso]>
<noscript><xml><o:OfficeDocumentSettings><o:PixelsPerInch>96</o:PixelsPerInch></o:OfficeDocumentSettings></xml></noscript>
<style>td,th,div,p,a,span{font-family:'Malgun Gothic',Arial,sans-serif !important;}</style>
<![endif]-->
<style>
  body{margin:0;padding:0;width:100% !important;-webkit-text-size-adjust:100%;-ms-text-size-adjust:100%;}
  table{border-collapse:collapse;mso-table-lspace:0;mso-table-rspace:0;}
  img{border:0;outline:none;text-decoration:none;-ms-interpolation-mode:bicubic;display:block;}
  a{text-decoration:none;}
  @media only screen and (max-width:620px){
    .container{width:100% !important;}
    .px{padding-left:20px !important;padding-right:20px !important;}
    .h1{font-size:24px !important;line-height:34px !important;}
    .h2{font-size:20px !important;line-height:30px !important;}
    .stack{display:block !important;width:100% !important;}
    .stack-logo{padding:0 0 16px 0 !important;border-right:0 !important;text-align:center !important;}
    .stack-logo img{margin:0 auto !important;}
    .stack-text{padding:16px 0 0 0 !important;border-top:1px solid #d6dcff !important;}
    .pill{display:inline-block !important;margin:0 3px 8px !important;}
  }
</style>
</head>
<body style="margin:0;padding:0;background-color:#0c1f29;">

<!-- 미리보기 텍스트(받은편지함 목록에 보이는 한 줄) -->
<div style="display:none;max-height:0;overflow:hidden;mso-hide:all;font-size:1px;line-height:1px;color:#0c1f29;">
  공모전·경진대회·해커톤 모집 공고, 세모챌에 함께 등록하고 도전자들에게 한 번 더 알려 보세요.&#8199;&#847;&#8199;&#847;&#8199;&#847;&#8199;&#847;&#8199;&#847;&#8199;&#847;&#8199;&#847;&#8199;&#847;&#8199;&#847;&#8199;&#847;
</div>

<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#0c1f29" style="background-color:#0c1f29;">
<tr><td align="center" style="padding:0;">

<!--[if mso]><table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0"><tr><td><![endif]-->
<table role="presentation" class="container" width="600" cellpadding="0" cellspacing="0" border="0" style="width:600px;max-width:600px;word-break:keep-all;font-family:'Pretendard','Apple SD Gothic Neo','Malgun Gothic','맑은 고딕',sans-serif;">

  <!-- ===== HERO ===== -->
  <tr>
    <td bgcolor="#2b2eba" style="background-color:#2b2eba;">
      <a href="https://www.semochall.com" target="_blank">
        <img src="{{ASSETS}}/hero.jpg" width="600" alt="세모챌 SEMOCHALL - 세상의 모든 챌린지. 공모전·경진대회·해커톤 등 12개 분야 광고 등록·행사 운영 지원 안내" style="width:100%;max-width:600px;height:auto;display:block;color:#ffffff;font-size:16px;font-weight:bold;">
      </a>
    </td>
  </tr>

  <!-- ===== INTRO ===== -->
  <tr>
    <td class="px" background="{{ASSETS}}/intro-bg.jpg" bgcolor="#1c149f" valign="top" style="background-color:#1c149f;background-image:url('{{ASSETS}}/intro-bg.jpg');background-size:cover;background-position:center top;background-repeat:no-repeat;padding:28px 40px 40px;">
<!--[if gte mso 9]><v:rect xmlns:v="urn:schemas-microsoft-com:vml" fill="true" stroke="false" style="width:600px;"><v:fill type="frame" src="{{ASSETS}}/intro-bg.jpg" color="#1c149f" /><v:textbox style="mso-fit-shape-to-text:true" inset="0,0,0,0"><![endif]-->
<div>
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
        <tr>
          <td align="center" style="font-size:17px;line-height:26px;color:#ffffff;">
            도전을 찾는 참가자들에게 <span style="color:#48d3ff;font-weight:bold;">행사 소식을 한 번 더</span> 전해 드립니다.
          </td>
        </tr>
        <tr>
          <td align="center" class="h1" style="padding-top:8px;font-size:30px;line-height:40px;font-weight:bold;color:#ffffff;">
            세모챌로 알려 보세요
          </td>
        </tr>
        <tr><td style="height:28px;line-height:28px;font-size:0;">&nbsp;</td></tr>
        <!-- 인사말 카드 -->
        <tr>
          <td align="center" bgcolor="#b6b3ea" style="background-color:#b6b3ea;border-radius:10px;padding:26px 24px;font-size:15px;line-height:25px;color:#1c1640;">
            {{GREETING}}
          </td>
        </tr>
        <tr><td style="height:14px;line-height:14px;font-size:0;">&nbsp;</td></tr>
        <!-- 서비스 소개 카드 -->
        <tr>
          <td bgcolor="#ffffff" style="background-color:#ffffff;border-radius:10px;padding:24px;">
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
              <tr>
                <td class="stack stack-logo" width="170" valign="middle" style="width:170px;padding-right:20px;border-right:1px solid #d6dcff;">
                  <img src="{{ASSETS}}/logo.png" width="160" alt="세모챌" style="width:160px;height:auto;color:#0070ff;font-size:20px;font-weight:bold;">
                </td>
                <td class="stack stack-text" valign="middle" style="padding-left:20px;font-size:14px;line-height:23px;color:#222222;">
                  공모전·경진대회·해커톤 등 다양한 도전의 기회를 소개하고 행사 홍보와 참가자 모집·관리를 지원하는 플랫폼입니다.
                  준비하신 행사가 필요한 참가자들에게 잘 전달될 수 있도록 함께하고자 합니다.
                </td>
              </tr>
            </table>
          </td>
        </tr>
      </table>
</div>
<!--[if gte mso 9]></v:textbox></v:rect><![endif]-->
    </td>
  </tr>

  <!-- ===== 01 ===== -->
  <tr>
    <td class="px" background="{{ASSETS}}/section1-bg.jpg" bgcolor="#180d37" valign="top" style="background-color:#180d37;background-image:url('{{ASSETS}}/section1-bg.jpg');background-size:cover;background-position:center top;background-repeat:no-repeat;padding:44px 40px 44px;">
<!--[if gte mso 9]><v:rect xmlns:v="urn:schemas-microsoft-com:vml" fill="true" stroke="false" style="width:600px;"><v:fill type="frame" src="{{ASSETS}}/section1-bg.jpg" color="#180d37" /><v:textbox style="mso-fit-shape-to-text:true" inset="0,0,0,0"><![endif]-->
<div>
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
        <tr><td align="center" style="font-size:13px;line-height:18px;color:#a98cff;font-weight:bold;">01</td></tr>
        <tr><td align="center" style="font-size:18px;line-height:26px;color:#8fb8ff;font-weight:bold;">세모챌</td></tr>
        <tr><td align="center" class="h2" style="padding-top:6px;font-size:25px;line-height:35px;color:#ffffff;font-weight:bold;">추가 홍보 채널로 활용해 보세요</td></tr>
        <tr>
          <td align="center" style="padding-top:20px;font-size:15px;line-height:25px;color:#e6e4f5;">
            기관 홈페이지나 다른 채널에서 이미 참가자를 모집하고 계시더라도,
            세모챌에 공고를 함께 등록하여 행사 소식을 알리실 수 있습니다.
            기존 모집 공고와 접수 경로를 바탕으로 등록 방법을 안내해 드리겠습니다.
          </td>
        </tr>
        <tr><td style="height:28px;line-height:28px;font-size:0;">&nbsp;</td></tr>
        <tr>
          <td bgcolor="#ffffff" style="background-color:#ffffff;border-radius:10px;padding:28px 28px 24px;">
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
              <tr><td align="center" style="padding-bottom:18px;font-size:15px;line-height:22px;color:#2a1a6e;font-weight:bold;">플랫폼으로 모집·관리까지 하고 싶다면</td></tr>
              <tr><td style="padding:8px 0;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
    <td width="34" valign="middle" style="width:34px;"><table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td width="24" height="24" align="center" valign="middle" bgcolor="#1c1446" style="width:24px;height:24px;background-color:#1c1446;border-radius:12px;color:#ffffff;font-size:13px;line-height:24px;font-weight:bold;">1</td></tr></table></td>
    <td width="72" valign="middle" style="width:72px;"><img src="{{ASSETS}}/icon-page.png" width="60" height="60" alt="" style="width:60px;height:60px;"></td>
    <td valign="middle" style="padding-left:14px;border-left:1px solid #d9d9e3;">
      <div style="font-size:16px;line-height:23px;color:#111111;font-weight:bold;">행사 소개 페이지</div>
      <div style="font-size:13px;line-height:20px;color:#444444;">페이지 구성 및 모집 공고 홍보</div>
    </td>
  </tr></table>
</td></tr>
<tr><td style="padding:8px 0;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
    <td width="34" valign="middle" style="width:34px;"><table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td width="24" height="24" align="center" valign="middle" bgcolor="#1c1446" style="width:24px;height:24px;background-color:#1c1446;border-radius:12px;color:#ffffff;font-size:13px;line-height:24px;font-weight:bold;">2</td></tr></table></td>
    <td width="72" valign="middle" style="width:72px;"><img src="{{ASSETS}}/icon-form.png" width="60" height="60" alt="" style="width:60px;height:60px;"></td>
    <td valign="middle" style="padding-left:14px;border-left:1px solid #d9d9e3;">
      <div style="font-size:16px;line-height:23px;color:#111111;font-weight:bold;">맞춤 참가 신청서</div>
      <div style="font-size:13px;line-height:20px;color:#444444;">행사 특성에 맞는 신청서 구성</div>
    </td>
  </tr></table>
</td></tr>
<tr><td style="padding:8px 0;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
    <td width="34" valign="middle" style="width:34px;"><table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td width="24" height="24" align="center" valign="middle" bgcolor="#1c1446" style="width:24px;height:24px;background-color:#1c1446;border-radius:12px;color:#ffffff;font-size:13px;line-height:24px;font-weight:bold;">3</td></tr></table></td>
    <td width="72" valign="middle" style="width:72px;"><img src="{{ASSETS}}/icon-team.png" width="60" height="60" alt="" style="width:60px;height:60px;"></td>
    <td valign="middle" style="padding-left:14px;border-left:1px solid #d9d9e3;">
      <div style="font-size:16px;line-height:23px;color:#111111;font-weight:bold;">개인·팀 모집 및 접수</div>
      <div style="font-size:13px;line-height:20px;color:#444444;">참가자 모집과 접수 관리</div>
    </td>
  </tr></table>
</td></tr>
<tr><td style="padding:8px 0;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
    <td width="34" valign="middle" style="width:34px;"><table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td width="24" height="24" align="center" valign="middle" bgcolor="#1c1446" style="width:24px;height:24px;background-color:#1c1446;border-radius:12px;color:#ffffff;font-size:13px;line-height:24px;font-weight:bold;">4</td></tr></table></td>
    <td width="72" valign="middle" style="width:72px;"><img src="{{ASSETS}}/icon-notice.png" width="60" height="60" alt="" style="width:60px;height:60px;"></td>
    <td valign="middle" style="padding-left:14px;border-left:1px solid #d9d9e3;">
      <div style="font-size:16px;line-height:23px;color:#111111;font-weight:bold;">참가자 공지 및 안내</div>
      <div style="font-size:13px;line-height:20px;color:#444444;">참가자 대상 소식 전달</div>
    </td>
  </tr></table>
</td></tr>
<tr><td style="padding:8px 0;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
    <td width="34" valign="middle" style="width:34px;"><table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td width="24" height="24" align="center" valign="middle" bgcolor="#1c1446" style="width:24px;height:24px;background-color:#1c1446;border-radius:12px;color:#ffffff;font-size:13px;line-height:24px;font-weight:bold;">5</td></tr></table></td>
    <td width="72" valign="middle" style="width:72px;"><img src="{{ASSETS}}/icon-data.png" width="60" height="60" alt="" style="width:60px;height:60px;"></td>
    <td valign="middle" style="padding-left:14px;border-left:1px solid #d9d9e3;">
      <div style="font-size:16px;line-height:23px;color:#111111;font-weight:bold;">참가 신청 데이터 통합 관리</div>
      <div style="font-size:13px;line-height:20px;color:#444444;">신청 정보를 한 곳에서 확인</div>
    </td>
  </tr></table>
</td></tr>
              <tr>
                <td align="center" style="padding-top:20px;font-size:13px;line-height:20px;color:#2a1a6e;">
                  행사별 모집 방식과 필요한 기능을 알려주시면, 담당자님께 맞는 이용 방법을 안내해 드리겠습니다.
                </td>
              </tr>
            </table>
          </td>
        </tr>
        <tr>
          <td align="center" style="padding-top:24px;">
            <!--[if mso]>
            <v:roundrect xmlns:v="urn:schemas-microsoft-com:vml" href="https://www.semochall.com" style="height:44px;v-text-anchor:middle;width:200px;" arcsize="50%" stroke="f" fillcolor="#0070ff">
              <center style="color:#ffffff;font-size:15px;font-weight:bold;">세모챌 둘러보기 →</center>
            </v:roundrect>
            <![endif]-->
            <!--[if !mso]><!-->
            <a href="https://www.semochall.com" target="_blank" style="display:inline-block;background-color:#0070ff;color:#ffffff;font-size:15px;font-weight:bold;line-height:44px;padding:0 30px;border-radius:22px;">세모챌 둘러보기&nbsp;&nbsp;→</a>
            <!--<![endif]-->
          </td>
        </tr>
      </table>
</div>
<!--[if gte mso 9]></v:textbox></v:rect><![endif]-->
    </td>
  </tr>

  <!-- ===== 02 ===== -->
  <tr>
    <td class="px" background="{{ASSETS}}/section2-bg.jpg" bgcolor="#091226" valign="top" style="background-color:#091226;background-image:url('{{ASSETS}}/section2-bg.jpg');background-size:cover;background-position:center top;background-repeat:no-repeat;padding:44px 40px 44px;">
<!--[if gte mso 9]><v:rect xmlns:v="urn:schemas-microsoft-com:vml" fill="true" stroke="false" style="width:600px;"><v:fill type="frame" src="{{ASSETS}}/section2-bg.jpg" color="#091226" /><v:textbox style="mso-fit-shape-to-text:true" inset="0,0,0,0"><![endif]-->
<div>
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
        <tr><td align="center" style="font-size:13px;line-height:18px;color:#7fa8ff;font-weight:bold;">02</td></tr>
        <tr><td align="center" style="font-size:18px;line-height:26px;color:#8fb8ff;font-weight:bold;">세모챌</td></tr>
        <tr><td align="center" class="h2" style="padding-top:6px;font-size:25px;line-height:35px;color:#ffffff;font-weight:bold;">공모전·경진대회 기획 및 운영 대행도 가능</td></tr>
        <tr>
          <td align="center" style="padding-top:20px;font-size:15px;line-height:25px;color:#e6e4f5;">
            세모챌을 운영하는 <strong style="color:#ffffff;">㈜마이스플랜즈</strong>는 IT 경진대회·공모전·해커톤 등을
            기획하고 운영하는 행사 전문 기업입니다.
            필요한 업무를 전체 또는 일부만 협의하여 대행할 수 있습니다.
          </td>
        </tr>
        <tr>
          <td align="center" style="padding-top:18px;font-size:0;line-height:0;">
            <span class="pill" style="display:inline-block;margin:0 3px 6px;padding:6px 16px;border:1px solid #5aa0ff;border-radius:18px;font-size:14px;line-height:18px;color:#8fc0ff;font-weight:bold;">기획팀</span><span class="pill" style="display:inline-block;margin:0 3px 6px;padding:6px 16px;border:1px solid #5aa0ff;border-radius:18px;font-size:14px;line-height:18px;color:#8fc0ff;font-weight:bold;">디자인팀 2D&amp;3D</span><span class="pill" style="display:inline-block;margin:0 3px 6px;padding:6px 16px;border:1px solid #5aa0ff;border-radius:18px;font-size:14px;line-height:18px;color:#8fc0ff;font-weight:bold;">영상팀</span><span class="pill" style="display:inline-block;margin:0 3px 6px;padding:6px 16px;border:1px solid #5aa0ff;border-radius:18px;font-size:14px;line-height:18px;color:#8fc0ff;font-weight:bold;">개발팀</span>
          </td>
        </tr>
        <tr><td style="height:24px;line-height:24px;font-size:0;">&nbsp;</td></tr>
        <tr>
          <td background="{{ASSETS}}/service-bg.jpg" bgcolor="#2142d2" valign="top" style="background-color:#2142d2;background-image:url('{{ASSETS}}/service-bg.jpg');background-size:cover;background-position:center top;background-repeat:no-repeat;border-radius:10px;padding:10px 28px;">
<!--[if gte mso 9]><v:rect xmlns:v="urn:schemas-microsoft-com:vml" fill="true" stroke="false" style="width:520px;"><v:fill type="frame" src="{{ASSETS}}/service-bg.jpg" color="#2142d2" /><v:textbox style="mso-fit-shape-to-text:true" inset="0,0,0,0"><![endif]-->
<div>
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
              <tr><td style="padding:16px 0;border-bottom:1px solid #4a66e0;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
    <td width="36" valign="top" style="width:36px;padding-top:1px;"><table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td width="24" height="24" align="center" valign="middle" bgcolor="#ffffff" style="width:24px;height:24px;background-color:#ffffff;border-radius:12px;color:#2142d2;font-size:13px;line-height:24px;font-weight:bold;">1</td></tr></table></td>
    <td valign="top">
      <div style="font-size:17px;line-height:24px;color:#ffffff;font-weight:bold;">기획 및 준비</div>
      <div style="padding-top:2px;font-size:13px;line-height:20px;color:#dfe5ff;">행사 콘셉트, 프로그램, 참가요강, 세부 운영계획 수립</div>
    </td>
  </tr></table>
</td></tr>
<tr><td style="padding:16px 0;border-bottom:1px solid #4a66e0;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
    <td width="36" valign="top" style="width:36px;padding-top:1px;"><table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td width="24" height="24" align="center" valign="middle" bgcolor="#ffffff" style="width:24px;height:24px;background-color:#ffffff;border-radius:12px;color:#2142d2;font-size:13px;line-height:24px;font-weight:bold;">2</td></tr></table></td>
    <td valign="top">
      <div style="font-size:17px;line-height:24px;color:#ffffff;font-weight:bold;">홍보 및 참가자 모집</div>
      <div style="padding-top:2px;font-size:13px;line-height:20px;color:#dfe5ff;">홍보 콘텐츠 기획, 모집 안내, 접수 관리, 참가자 문의 대응</div>
    </td>
  </tr></table>
</td></tr>
<tr><td style="padding:16px 0;border-bottom:1px solid #4a66e0;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
    <td width="36" valign="top" style="width:36px;padding-top:1px;"><table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td width="24" height="24" align="center" valign="middle" bgcolor="#ffffff" style="width:24px;height:24px;background-color:#ffffff;border-radius:12px;color:#2142d2;font-size:13px;line-height:24px;font-weight:bold;">3</td></tr></table></td>
    <td valign="top">
      <div style="font-size:17px;line-height:24px;color:#ffffff;font-weight:bold;">디자인·영상·콘텐츠 개발</div>
      <div style="padding-top:2px;font-size:13px;line-height:20px;color:#dfe5ff;">디자인, 영상 촬영 및 제작, 홈페이지 및 콘텐츠 제작</div>
    </td>
  </tr></table>
</td></tr>
<tr><td style="padding:16px 0;border-bottom:1px solid #4a66e0;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
    <td width="36" valign="top" style="width:36px;padding-top:1px;"><table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td width="24" height="24" align="center" valign="middle" bgcolor="#ffffff" style="width:24px;height:24px;background-color:#ffffff;border-radius:12px;color:#2142d2;font-size:13px;line-height:24px;font-weight:bold;">4</td></tr></table></td>
    <td valign="top">
      <div style="font-size:17px;line-height:24px;color:#ffffff;font-weight:bold;">대회 및 행사 운영</div>
      <div style="padding-top:2px;font-size:13px;line-height:20px;color:#dfe5ff;">심사·멘토링 운영 지원, 본선 행사, 시상식, 현장 운영</div>
    </td>
  </tr></table>
</td></tr>
<tr><td style="padding:16px 0;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
    <td width="36" valign="top" style="width:36px;padding-top:1px;"><table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td width="24" height="24" align="center" valign="middle" bgcolor="#ffffff" style="width:24px;height:24px;background-color:#ffffff;border-radius:12px;color:#2142d2;font-size:13px;line-height:24px;font-weight:bold;">5</td></tr></table></td>
    <td valign="top">
      <div style="font-size:17px;line-height:24px;color:#ffffff;font-weight:bold;">사후관리</div>
      <div style="padding-top:2px;font-size:13px;line-height:20px;color:#dfe5ff;">참가자 만족도 조사, 운영 결과 정리, 결과보고서 작성</div>
    </td>
  </tr></table>
</td></tr>
            </table>
</div>
<!--[if gte mso 9]></v:textbox></v:rect><![endif]-->
          </td>
        </tr>
        <tr>
          <td align="center" style="padding-top:18px;font-size:13px;line-height:20px;color:#c9cde6;">
            행사별 모집 방식과 필요한 기능을 알려주시면, 담당자님께 맞는 이용 방법을 안내해 드리겠습니다.
          </td>
        </tr>
        <tr>
          <td align="center" style="padding-top:24px;">
            <!--[if mso]>
            <v:roundrect xmlns:v="urn:schemas-microsoft-com:vml" href="https://biz.semochall.com/#inquiry" style="height:44px;v-text-anchor:middle;width:220px;" arcsize="50%" stroke="f" fillcolor="#0070ff">
              <center style="color:#ffffff;font-size:15px;font-weight:bold;">운영 대행 문의하기 →</center>
            </v:roundrect>
            <![endif]-->
            <!--[if !mso]><!-->
            <a href="https://biz.semochall.com/#inquiry" target="_blank" style="display:inline-block;background-color:#0070ff;color:#ffffff;font-size:15px;font-weight:bold;line-height:44px;padding:0 30px;border-radius:22px;">운영 대행 문의하기&nbsp;&nbsp;→</a>
            <!--<![endif]-->
          </td>
        </tr>
      </table>
</div>
<!--[if gte mso 9]></v:textbox></v:rect><![endif]-->
    </td>
  </tr>

  <!-- ===== 03 ===== -->
  <tr>
    <td class="px" background="{{ASSETS}}/section3-bg.jpg" bgcolor="#152937" valign="top" style="background-color:#152937;background-image:url('{{ASSETS}}/section3-bg.jpg');background-size:cover;background-position:center top;background-repeat:no-repeat;padding:44px 40px 40px;">
<!--[if gte mso 9]><v:rect xmlns:v="urn:schemas-microsoft-com:vml" fill="true" stroke="false" style="width:600px;"><v:fill type="frame" src="{{ASSETS}}/section3-bg.jpg" color="#152937" /><v:textbox style="mso-fit-shape-to-text:true" inset="0,0,0,0"><![endif]-->
<div>
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
        <tr><td align="center" style="font-size:13px;line-height:18px;color:#7fc4ff;font-weight:bold;">03</td></tr>
        <tr><td align="center" style="font-size:18px;line-height:26px;color:#8fc4ff;font-weight:bold;">세모챌</td></tr>
        <tr><td align="center" class="h2" style="padding-top:6px;font-size:25px;line-height:35px;color:#ffffff;font-weight:bold;">궁금하신 점은 이메일로 편하게 회신 주세요</td></tr>
        <!-- 버튼 -->
        <tr>
          <td align="center" style="padding-top:24px;">
            <!--[if mso]>
            <v:roundrect xmlns:v="urn:schemas-microsoft-com:vml" href="https://www.semochall.com" style="height:44px;v-text-anchor:middle;width:200px;" arcsize="50%" stroke="f" fillcolor="#0070ff">
              <center style="color:#ffffff;font-size:15px;font-weight:bold;">세모챌 둘러보기 →</center>
            </v:roundrect>
            <![endif]-->
            <!--[if !mso]><!-->
            <a href="https://www.semochall.com" target="_blank" style="display:inline-block;background-color:#0070ff;color:#ffffff;font-size:15px;font-weight:bold;line-height:44px;padding:0 30px;border-radius:22px;">세모챌 둘러보기&nbsp;&nbsp;→</a>
            <!--<![endif]-->
          </td>
        </tr>
        <tr><td align="center" style="padding-top:10px;font-size:13px;line-height:18px;"><a href="https://www.semochall.com" target="_blank" style="color:#ffffff;">www.semochall.com</a></td></tr>
        <tr><td style="height:26px;line-height:26px;font-size:0;">&nbsp;</td></tr>
        <!-- 카드 1 -->
        <tr>
          <td align="center" bgcolor="#ffffff" style="background-color:#ffffff;border-radius:10px;padding:24px 20px;">
            <div style="font-size:18px;line-height:26px;color:#0070ff;font-weight:bold;">공고 등록이 궁금하다면</div>
            <div style="padding-top:4px;font-size:15px;line-height:24px;color:#222222;">기존 <strong>모집 공고 링크</strong> 또는 <strong>행사 안내 자료</strong>를 보내주세요.</div>
            <div style="padding-top:12px;font-size:13px;line-height:20px;color:#555555;">등록 절차와 플랫폼 이용 방법을 안내해 드립니다.</div>
          </td>
        </tr>
        <tr><td style="height:14px;line-height:14px;font-size:0;">&nbsp;</td></tr>
        <!-- 카드 2 -->
        <tr>
          <td align="center" bgcolor="#ffffff" style="background-color:#ffffff;border-radius:10px;padding:24px 20px;">
            <div style="font-size:18px;line-height:26px;color:#0070ff;font-weight:bold;">운영 대행을 검토 중이라면</div>
            <div style="padding-top:4px;font-size:15px;line-height:24px;color:#222222;"><strong>행사 일정</strong>과 <strong>지원이 필요한 업무</strong>를 함께 알려주세요.</div>
            <div style="padding-top:12px;font-size:13px;line-height:20px;color:#555555;">내용 확인 후 담당자가 연락드립니다.</div>
          </td>
        </tr>
        <tr>
          <td align="center" style="padding-top:32px;font-size:15px;line-height:25px;color:#e6eef2;">
            준비하시는 행사가 많은 관심 속에 성공적으로 개최되기를 응원합니다.<br>
            읽어주셔서 감사합니다.
          </td>
        </tr>
        <tr><td align="center" style="padding-top:22px;font-size:19px;line-height:26px;color:#ffffff;font-weight:bold;">세모챌 운영팀 드림</td></tr>
      </table>
</div>
<!--[if gte mso 9]></v:textbox></v:rect><![endif]-->
    </td>
  </tr>

  <!-- ===== FOOTER ===== -->
  <tr>
    <td class="px" background="{{ASSETS}}/footer-bg.jpg" bgcolor="#0e202b" valign="top" style="background-color:#0e202b;background-image:url('{{ASSETS}}/footer-bg.jpg');background-size:cover;background-position:center top;background-repeat:no-repeat;padding:0 40px 36px;">
<!--[if gte mso 9]><v:rect xmlns:v="urn:schemas-microsoft-com:vml" fill="true" stroke="false" style="width:600px;"><v:fill type="frame" src="{{ASSETS}}/footer-bg.jpg" color="#0e202b" /><v:textbox style="mso-fit-shape-to-text:true" inset="0,0,0,0"><![endif]-->
<div>
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-top:1px solid #3a4f5a;">
        <tr>
          <td style="padding-top:20px;">
            <img src="{{ASSETS}}/logo-footer.png" width="80" alt="세모챌" style="width:80px;height:auto;color:#ffffff;font-size:14px;font-weight:bold;">
          </td>
        </tr>
        <tr>
          <td style="padding-top:12px;font-size:12px;line-height:20px;color:#9fb0b8;">
            운영사 <span style="color:#ffffff;">㈜마이스플랜즈</span><br>
            <span style="color:#3b8cff;font-weight:bold;">T.</span> <span style="color:#ffffff;">051-783-1170</span> &nbsp;&nbsp;
            <span style="color:#3b8cff;font-weight:bold;">M.</span> <a href="mailto:mice@miceplans.com" style="color:#ffffff;">mice@miceplans.com</a>
          </td>
        </tr>
        <tr>
          <td style="padding-top:14px;font-size:11px;line-height:18px;color:#7d8f98;">
            본 메일은 공개된 모집 공고의 담당자 연락처로 1회 발송된 안내 메일입니다.<br>
            더 이상 수신을 원하지 않으시면 <a href="mailto:mice@miceplans.com?subject=%EC%88%98%EC%8B%A0%EA%B1%B0%EB%B6%80" style="color:#9fb0b8;text-decoration:underline;">수신거부</a>를 눌러 회신해 주세요.
            Unsubscribe: reply with “수신거부”.
          </td>
        </tr>
      </table>
</div>
<!--[if gte mso 9]></v:textbox></v:rect><![endif]-->
    </td>
  </tr>

</table>
<!--[if mso]></td></tr></table><![endif]-->

</td></tr>
</table>
</body>
</html>
`;
