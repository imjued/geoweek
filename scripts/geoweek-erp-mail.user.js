// ==UserScript==
// @name         Geoweek -> 지오스토리 ERP 주간보고 메일 자동입력
// @namespace    https://github.com/imjued/geoweek
// @version      1.0.0
// @description  geoweek에서 복사한 주간보고 메일(받는사람, 제목, 본문)을 그룹웨어 메일쓰기 화면에 자동으로 입력합니다.
// @author       geoweek
// @match        https://group.geostory.co.kr/*
// @grant        none
// ==/UserScript==

(function () {
    'use strict';

    const BUTTON_ID = 'geoweek-erp-autofill-btn';

    function isMailComposePage() {
        return location.href.includes('UDA0140') || location.href.includes('mailKind=');
    }

    function setNativeValue(el, value) {
        const proto = Object.getPrototypeOf(el);
        const descriptor = Object.getOwnPropertyDescriptor(proto, 'value');
        if (descriptor && descriptor.set) {
            descriptor.set.call(el, value);
        } else {
            el.value = value;
        }
        el.dispatchEvent(new Event('input', { bubbles: true }));
        el.dispatchEvent(new Event('change', { bubbles: true }));
    }

    function findInputByLabelOrPlaceholder(placeholderText, labelText) {
        // 1. placeholder로 찾기
        const inputs = Array.from(document.querySelectorAll('input[type="text"], input:not([type])'));
        const byPlaceholder = inputs.find(
            (el) => el.placeholder && el.placeholder.includes(placeholderText)
        );
        if (byPlaceholder) return byPlaceholder;

        // 2. 라벨 텍스트 근처의 input 찾기
        const allElements = Array.from(document.querySelectorAll('th, td, label, span, div'));
        for (const el of allElements) {
            if (el.children.length === 0 && el.textContent && el.textContent.trim() === labelText) {
                const row = el.closest('tr') || el.parentElement?.parentElement;
                if (row) {
                    const input = row.querySelector('input[type="text"], input:not([type])');
                    if (input) return input;
                }
            }
        }
        return null;
    }

    function fillBodyEditor(bodyText) {
        const pStyle = 'font-family:굴림체;font-size:9pt;color:rgb(0, 0, 0);margin-top:0px;margin-bottom:0px;line-height:1.2;';
        const htmlContent = bodyText
            .split('\n')
            .map((line) => {
                const escaped = line.replace(/</g, '&lt;').replace(/>/g, '&gt;');
                return `<p style="${pStyle}">${line.trim() === '' ? '<br />' : escaped}</p>`;
            })
            .join('');

        // 1. 메인 문서의 contenteditable 찾기
        const directEditable = document.querySelector('[contenteditable="true"]');
        if (directEditable) {
            directEditable.focus();
            directEditable.innerHTML = htmlContent;
            directEditable.dispatchEvent(new Event('input', { bubbles: true }));
            return true;
        }

        // 2. iframe 내부 에디터 찾기 (더존 / 웹에디터 공통)
        const iframes = Array.from(document.querySelectorAll('iframe'));
        for (const iframe of iframes) {
            try {
                const doc = iframe.contentDocument || iframe.contentWindow?.document;
                if (!doc) continue;

                const editable = doc.querySelector('[contenteditable="true"]') || doc.body;
                if (editable && (editable.isContentEditable || doc.designMode === 'on' || iframe.id?.toLowerCase().includes('editor') || doc.body)) {
                    // 중첩 iframe (예: Dext5 / Synap 등) 확인
                    const innerIframes = Array.from(doc.querySelectorAll('iframe'));
                    for (const inner of innerIframes) {
                        try {
                            const innerDoc = inner.contentDocument || inner.contentWindow?.document;
                            const innerEditable = innerDoc?.querySelector('[contenteditable="true"]') || innerDoc?.body;
                            if (innerEditable) {
                                innerEditable.focus();
                                innerEditable.innerHTML = htmlContent;
                                innerEditable.dispatchEvent(new Event('input', { bubbles: true }));
                                return true;
                            }
                        } catch (_) {}
                    }

                    editable.focus();
                    editable.innerHTML = htmlContent;
                    editable.dispatchEvent(new Event('input', { bubbles: true }));
                    return true;
                }
            } catch (_) {
                // cross-origin iframe 무시
            }
        }
        return false;
    }

    async function handleAutoFill() {
        let rawText = '';
        try {
            rawText = await navigator.clipboard.readText();
        } catch (err) {
            alert('클립보드 읽기 권한이 필요합니다. 브라우저 상단의 클립보드 허용을 눌러주세요.');
            return;
        }

        let data = null;
        try {
            data = JSON.parse(rawText);
        } catch (_) {
            // JSON이 아닌 경우
        }

        if (!data || !data.__geoweek_erp_mail__) {
            alert('클립보드에 Geoweek 자동입력 데이터가 없습니다.\nGeoweek에서 [ERP 메일쓰기 열기] 버튼을 먼저 눌러주세요.');
            return;
        }

        const results = [];

        // 1. 받는사람
        const toInput = findInputByLabelOrPlaceholder('받는사람을 입력해주세요', '받는사람');
        if (toInput && data.to) {
            toInput.focus();
            setNativeValue(toInput, data.to);
            toInput.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', keyCode: 13, bubbles: true }));
            toInput.dispatchEvent(new KeyboardEvent('keyup', { key: 'Enter', keyCode: 13, bubbles: true }));
            results.push('받는사람');
        }

        // 2. 제목
        const subjectInput = findInputByLabelOrPlaceholder('제목을 입력해주세요', '제목');
        if (subjectInput && data.subject) {
            subjectInput.focus();
            setNativeValue(subjectInput, data.subject);
            results.push('제목');
        }

        // 3. 본문
        if (data.body && fillBodyEditor(data.body)) {
            results.push('본문');
        }

        if (results.length > 0) {
            const btn = document.getElementById(BUTTON_ID);
            if (btn) {
                const orig = btn.innerHTML;
                btn.innerHTML = `✅ 입력 완료 (${results.join(', ')})`;
                setTimeout(() => {
                    btn.innerHTML = orig;
                }, 2500);
            }
        } else {
            alert('메일 입력칸을 찾지 못했습니다. 메일쓰기 화면이 완전히 로드된 후 다시 눌러주세요.');
        }
    }

    function ensureButton() {
        const existing = document.getElementById(BUTTON_ID);
        if (!isMailComposePage()) {
            if (existing) existing.remove();
            return;
        }
        if (existing) return;

        const btn = document.createElement('button');
        btn.id = BUTTON_ID;
        btn.type = 'button';
        btn.innerHTML = '📋 주간보고 자동입력';
        Object.assign(btn.style, {
            position: 'fixed',
            bottom: '24px',
            right: '24px',
            zIndex: '99999',
            padding: '10px 16px',
            backgroundColor: '#4f46e5',
            color: '#ffffff',
            border: 'none',
            borderRadius: '10px',
            fontSize: '13px',
            fontWeight: '700',
            cursor: 'pointer',
            boxShadow: '0 4px 12px rgba(79, 70, 229, 0.35)',
            fontFamily: 'Malgun Gothic, sans-serif',
        });
        btn.addEventListener('mouseenter', () => {
            btn.style.backgroundColor = '#4338ca';
        });
        btn.addEventListener('mouseleave', () => {
            btn.style.backgroundColor = '#4f46e5';
        });
        btn.addEventListener('click', handleAutoFill);
        document.body.appendChild(btn);
    }

    // SPA 라우팅 대응
    setInterval(ensureButton, 1000);
    ensureButton();
})();
