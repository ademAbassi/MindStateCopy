<#import "template.ftl" as layout>

<@layout.registrationLayout displayMessage=true; section>
    <#if section == "styles">
        <link rel="stylesheet" href="${url.resourcesPath}/styles/login.css" />
    <#elseif section == "form">

    <div class="page">

      <!-- ── LEFT PANEL ── -->
      <div class="side">
        <div class="side-blob"></div>
        <div class="side-blob2"></div>

        <div class="side-logo">
          <div class="side-logo-name">Intelligo!</div>
          <div class="side-logo-sub">by MindState AI</div>
        </div>

        <div class="side-hero">
          <div class="side-badge">
            <div class="side-badge-dot"></div>
            Plateforme IA entreprise
          </div>

          <h1>Vos opérations métier,<br><em>pilotées par IA</em></h1>

          <p class="side-desc"><span id="stream-text"></span><span class="stream-cursor">|</span></p>

          <div class="home-preview">
            <div class="preview-topline">
              <div class="preview-label">
                <span class="preview-orbit"></span>
                <span>
                  <strong>MindState Reasoner</strong>
                  <em>Essai public</em>
                </span>
              </div>
              <div class="preview-status">
                <span></span>
                Websearch activé
              </div>
            </div>
            <div class="preview-input">
              <div class="preview-input-copy">
                <textarea id="trial-message" rows="1" maxlength="900" placeholder="Analysez une action, un marché ou un workflow métier..."></textarea>
              </div>
              <button type="button" id="trial-send" class="preview-send" aria-label="Envoyer la question d'essai">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">
                  <path d="m22 2-7 20-4-9-9-4Z"/>
                  <path d="M22 2 11 13"/>
                </svg>
              </button>
            </div>
            <div class="preview-actions">
              <button type="button" data-trial-prompt="Comment Intelligo peut m'aider à automatiser mes opérations métier ?">
                <span>01</span>
                Découvrir Intelligo
              </button>
              <button type="button" data-trial-prompt="Donne-moi un exemple d'agent métier utile pour une équipe finance.">
                <span>02</span>
                Exemple agent métier
              </button>
              <button type="button" data-trial-prompt="Cours d'action TSLA avec graphique et sources.">
                <span>03</span>
                Question bourse
              </button>
            </div>
            <div id="trial-chat-window" class="trial-chat-window" hidden>
              <div class="trial-chat-panel" role="dialog" aria-modal="true" aria-labelledby="trial-chat-title">
                <div class="trial-chat-header">
                  <div class="trial-chat-title-wrap">
                    <span class="trial-chat-kicker">Essai public · websearch activé</span>
                    <strong id="trial-chat-title">MindState Reasoner</strong>
                  </div>
                  <button type="button" id="trial-chat-close" aria-label="Fermer la conversation">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round">
                      <path d="M18 6 6 18"/>
                      <path d="m6 6 12 12"/>
                    </svg>
                  </button>
                </div>
                <div id="trial-chat-messages" class="trial-chat-messages"></div>
                <div class="trial-chat-composer">
                  <textarea id="trial-modal-message" rows="1" maxlength="900" placeholder="Continuez la discussion..."></textarea>
                  <button type="button" id="trial-modal-send" aria-label="Envoyer dans la conversation">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">
                      <path d="m22 2-7 20-4-9-9-4Z"/>
                      <path d="M22 2 11 13"/>
                    </svg>
                  </button>
                </div>
              </div>
            </div>
            <div id="trial-response" class="trial-response" hidden></div>
            <div class="trial-quota">
              <span>Essai public sécurisé</span>
              <span>Sources web cliquables</span>
              <span>Réponses avec visuels</span>
            </div>
          </div>

          <div class="side-features">
            <div class="side-feat">
              <div class="feat-dot">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                  <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>
                </svg>
              </div>
              Chat &amp; agents métiers intégrés
            </div>
            <div class="side-feat">
              <div class="feat-dot">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                  <rect x="3" y="11" width="18" height="11" rx="2"/>
                  <path d="M7 11V7a5 5 0 0 1 10 0v4"/>
                </svg>
              </div>
              Connexions SSO sécurisées
            </div>
            <div class="side-feat">
              <div class="feat-dot">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                  <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/>
                  <circle cx="9" cy="7" r="4"/>
                  <path d="M23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/>
                </svg>
              </div>
              Gestion fine des utilisateurs
            </div>
            <div class="side-feat">
              <div class="feat-dot">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                  <polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/>
                </svg>
              </div>
              Monitoring &amp; logs temps réel
            </div>
          </div>
        </div>

        <div class="side-proof">
          <div class="trust-badge">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
              <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>
            </svg>
            Données sécurisées
          </div>
          <div class="trust-badge">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
              <polyline points="20 6 9 17 4 12"/>
            </svg>
            Conforme RGPD
          </div>
          <div class="trust-badge">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
              <rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>
            </svg>
            Chiffrement bout en bout
          </div>
        </div>

        <div class="side-footer">
          <img src="${url.resourcesPath}/images/favicon.png" alt="" />
          <span>Copyright 2026 by MindState AI</span>
        </div>
      </div>

      <!-- ── RIGHT PANEL ── -->
      <div class="main">
        <div class="login-form">

          <div class="form-header">
            <h1>Accès Intelligo!</h1>
            <p>Connectez-vous à votre espace de travail MindState AI.</p>
          </div>

          <#if message?has_content && (message.type != 'warning' || !isAppInitiatedAction??)>
            <div class="alert alert-${message.type}">
              ${message.summary?no_esc}
            </div>
          </#if>

          <form id="kc-form-login" action="${url.loginAction}" method="post">

            <div class="form-group">
              <label for="username">Identifiant ou e-mail</label>
              <div class="input-wrapper">
                <span class="input-icon">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                    <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/>
                    <circle cx="12" cy="7" r="4"/>
                  </svg>
                </span>
                <input
                  type="text"
                  id="username"
                  name="username"
                  value="${(login.username!'')}"
                  placeholder="votre@email.com"
                  required autofocus
                  autocomplete="username"
                />
              </div>
            </div>

            <div class="form-group">
              <label for="password">Mot de passe</label>
              <div class="input-wrapper">
                <span class="input-icon">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                    <rect x="3" y="11" width="18" height="11" rx="2"/>
                    <path d="M7 11V7a5 5 0 0 1 10 0v4"/>
                  </svg>
                </span>
                <input
                  type="password"
                  id="password"
                  name="password"
                  placeholder="••••••••"
                  required
                  autocomplete="current-password"
                />
                <button type="button" class="password-toggle" onclick="togglePassword()" aria-label="Afficher / masquer">
                  <svg id="eye-closed" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                    <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/>
                    <line x1="1" y1="1" x2="23" y2="23"/>
                  </svg>
                  <svg id="eye-open" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="display:none">
                    <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/>
                    <circle cx="12" cy="12" r="3"/>
                  </svg>
                </button>
              </div>
            </div>

            <div class="form-options">
              <div class="checkbox-wrapper">
                <input type="checkbox" id="rememberMe" name="rememberMe"
                  <#if login.rememberMe??>checked</#if>>
                <label for="rememberMe">Se souvenir de moi</label>
              </div>
              <#if realm.resetPasswordAllowed>
                <a href="${url.loginResetCredentialsUrl}" class="forgot-link">Mot de passe oublié ?</a>
              </#if>
            </div>

            <button type="submit" class="login-btn" id="kc-login">
              Se connecter →
            </button>

            <#if social?? && social.providers?? && social.providers?size != 0>
              <div class="divider">
                <div class="divider-line"></div>
                <span class="divider-text">ou continuer avec</span>
                <div class="divider-line"></div>
              </div>
              <#list social.providers as p>
                <button type="button" onclick="location.href='${p.loginUrl}'" class="microsoft-btn">
                  <span class="microsoft-icon"></span>
                  ${p.displayName}
                </button>
              </#list>
            </#if>

            <div class="contact-section">
              Pas encore de compte ?
              <#if url.registrationUrl??>
                <a href="${url.registrationUrl}" class="contact-link">Créer un compte</a>
              <#else>
                <a href="mailto:support@mindstate.tech" class="contact-link">Contactez-nous</a>
              </#if>
            </div>

          </form>
        </div>
      </div>

    </div>

    <script>
      (function () {
        var text = "Pilotez vos opérations en temps réel avec une IA qui comprend votre métier \u2014 de la donnée à la décision, en quelques secondes.";
        var el = document.getElementById("stream-text");
        var cursor = document.querySelector(".stream-cursor");
        var i = 0;
        var delay = 28;
        function type() {
          if (i < text.length) {
            el.textContent += text.charAt(i++);
            setTimeout(type, delay);
          } else {
            cursor.style.display = "none";
          }
        }
        setTimeout(type, 600);
      })();

      function togglePassword() {
        var input     = document.getElementById('password');
        var eyeOpen   = document.getElementById('eye-open');
        var eyeClosed = document.getElementById('eye-closed');
        if (input.type === 'password') {
          input.type = 'text';
          eyeOpen.style.display   = 'block';
          eyeClosed.style.display = 'none';
        } else {
          input.type = 'password';
          eyeOpen.style.display   = 'none';
          eyeClosed.style.display = 'block';
        }
      }

      (function () {
        var textarea = document.getElementById("trial-message");
        var send = document.getElementById("trial-send");
        var responseBox = document.getElementById("trial-response");
        var chatWindow = document.getElementById("trial-chat-window");
        var chatMessages = document.getElementById("trial-chat-messages");
        var chatClose = document.getElementById("trial-chat-close");
        var modalTextarea = document.getElementById("trial-modal-message");
        var modalSend = document.getElementById("trial-modal-send");
        var quickPrompts = document.querySelectorAll("[data-trial-prompt]");
        if (!textarea || !send || !responseBox || !chatWindow || !chatMessages || !modalTextarea || !modalSend) return;

        var sessionKey = "mindstate_public_trial_session";
        var apiBase = window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1"
          ? "http://localhost:8000/ai"
          : "https://ai.mindstate.tech/ai";

        function setLoading(loading) {
          send.disabled = loading;
          textarea.disabled = loading;
          modalSend.disabled = loading;
          modalTextarea.disabled = loading;
          send.classList.toggle("is-loading", loading);
          modalSend.classList.toggle("is-loading", loading);
        }

        function escapeHtml(value) {
          return String(value || "")
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;")
            .replace(/'/g, "&#039;");
        }

        function renderTrialReply(value) {
          var headingPattern = new RegExp("^" + "#" + "{1,4}\\s+");
          var headingCleanup = new RegExp("^" + "#" + "{1,4}\\s+");
          var urlPattern = /(https?:\/\/[^\s<]+[^<.,;:\s])/g;
          var linkTokens = [];
          var cleanedValue = String(value || "")
            .replace(/\n\s*(Sources?|Références?|References?|Bibliographie|Liens utiles|Sources de suivi en temps réel)\s*:?\s*[\s\S]*$/i, "")
            .replace(/\n\s*\[\d+\]\s+[^\n]+https?:\/\/[^\n]+/gi, "");
          var safe = escapeHtml(cleanedValue)
            .replace(/\[([^\]]+)\]\((https?:\/\/[^)]+)\)/g, function (_, label, url) {
              var token = "__MS_LINK_" + linkTokens.length + "__";
              linkTokens.push('<a href="' + url + '" target="_blank" rel="noopener noreferrer">' + label + '</a>');
              return token;
            })
            .replace(urlPattern, '<a href="$1" target="_blank" rel="noopener noreferrer">$1</a>')
            .replace(/__MS_LINK_(\d+)__/g, function (_, index) {
              return linkTokens[Number(index)] || "";
            })
            .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
            .replace(/\*([^*]+)\*/g, "<strong>$1</strong>")
            .replace(/\*/g, "");

          var lines = safe.split(/\n/);
          var html = "";
          var inList = false;

          lines.forEach(function (line) {
            var trimmed = line.trim();
            if (!trimmed) {
              if (inList) {
                html += "</ul>";
                inList = false;
              }
              html += "<br>";
              return;
            }

            if (/^[-–—]\s+/.test(trimmed)) {
              if (!inList) {
                html += "<ul>";
                inList = true;
              }
              html += "<li>" + trimmed.replace(/^[-–—]\s+/, "") + "</li>";
              return;
            }

            if (inList) {
              html += "</ul>";
              inList = false;
            }

            if (headingPattern.test(trimmed)) {
              html += "<h4>" + trimmed.replace(headingCleanup, "") + "</h4>";
            } else {
              html += "<p>" + trimmed + "</p>";
            }
          });

          if (inList) html += "</ul>";

          return html;
        }

        function showResponse(text, isError) {
          responseBox.hidden = false;
          responseBox.classList.toggle("is-error", !!isError);
          if (isError) {
            responseBox.textContent = text;
          } else {
            responseBox.innerHTML = renderTrialReply(text);
          }
        }

        function openChatWindow() {
          chatWindow.hidden = false;
          chatWindow.classList.add("is-open");
          document.body.classList.add("trial-chat-open");
          window.setTimeout(function () { modalTextarea.focus(); }, 80);
        }

        function appendChatMessage(role, text, isLoading) {
          var item = document.createElement("div");
          item.className = "trial-chat-message trial-chat-message-" + role + (isLoading ? " is-loading" : "");

          var bubble = document.createElement("div");
          bubble.className = "trial-chat-bubble";
          if (role === "assistant") {
            bubble.innerHTML = renderTrialReply(text || "");
          } else {
            bubble.textContent = text || "";
          }

          item.appendChild(bubble);
          chatMessages.appendChild(item);
          chatMessages.scrollTop = chatMessages.scrollHeight;
          return bubble;
        }

        function createChartElement(chart) {
          if (!chart || !Array.isArray(chart.points) || chart.points.length === 0) return null;

          var card = document.createElement("div");
          card.className = "trial-chart-card trial-chart-" + (chart.type || "line");

          var title = document.createElement("div");
          title.className = "trial-chart-title";
          title.textContent = chart.title || "Graphique";
          card.appendChild(title);

          if (chart.subtitle) {
            var subtitle = document.createElement("div");
            subtitle.className = "trial-chart-subtitle";
            subtitle.textContent = chart.subtitle;
            card.appendChild(subtitle);
          }

          var points = chart.points.slice(0, 8).map(function (point) {
            return {
              label: String(point.label || ""),
              value: Number(point.value || 0)
            };
          });
          var values = points.map(function (point) { return point.value; });
          var min = Math.min.apply(Math, values);
          var max = Math.max.apply(Math, values);
          var range = Math.max(max - min, 1);
          var unit = chart.unit || "";
          function formatChartValue(value) {
            var rounded = Math.round(value * 100) / 100;
            return rounded + unit;
          }

          if (chart.type === "bar") {
            var bars = document.createElement("div");
            bars.className = "trial-chart-bars";
            points.forEach(function (point) {
              var row = document.createElement("div");
              row.className = "trial-chart-bar-row";
              var label = document.createElement("span");
              label.textContent = point.label;
              var track = document.createElement("div");
              track.className = "trial-chart-bar-track";
              var fill = document.createElement("div");
              fill.className = "trial-chart-bar-fill";
              fill.style.width = Math.max(8, Math.round(((point.value - min) / range) * 92) + 8) + "%";
              track.appendChild(fill);
              var value = document.createElement("strong");
              value.textContent = point.value + unit;
              row.appendChild(label);
              row.appendChild(track);
              row.appendChild(value);
              bars.appendChild(row);
            });
            card.appendChild(bars);
            return card;
          }

          function shortChartLabel(label) {
            if (!label) return "";
            return label.length > 12 ? label.slice(0, 11) + "..." : label;
          }

          var width = 760;
          var height = 300;
          var padLeft = 42;
          var padRight = 34;
          var padTop = 36;
          var padBottom = 36;
          var plotWidth = width - padLeft - padRight;
          var plotHeight = height - padTop - padBottom;
          var coords = points.map(function (point, index) {
            var x = padLeft + (index * plotWidth) / Math.max(points.length - 1, 1);
            var y = padTop + ((max - point.value) / range) * plotHeight;
            return { x: x, y: y, point: point };
          });
          var path = coords.map(function (coord, index) {
            return (index === 0 ? "M " : "L ") + coord.x.toFixed(1) + " " + coord.y.toFixed(1);
          }).join(" ");
          var baseline = height - padBottom;
          var area = path + " L " + coords[coords.length - 1].x.toFixed(1) + " " + baseline + " L " + coords[0].x.toFixed(1) + " " + baseline + " Z";
          var grid = [0, 1, 2].map(function (step) {
            var value = max - step * (range / 2);
            var y = padTop + ((max - value) / range) * plotHeight;
            return '<line class="trial-chart-grid" x1="' + padLeft + '" x2="' + (width - padRight) + '" y1="' + y.toFixed(1) + '" y2="' + y.toFixed(1) + '"></line>';
          }).join("");
          var circles = coords.map(function (coord) {
            var tooltip = escapeHtml(coord.point.label + " : " + formatChartValue(coord.point.value));
            return '<g class="trial-chart-point">' +
              '<circle class="trial-chart-hover" cx="' + coord.x.toFixed(1) + '" cy="' + coord.y.toFixed(1) + '" r="6.2" data-tooltip="' + tooltip + '"><title>' + tooltip + '</title></circle>' +
              '</g>';
          }).join("");

          var metrics = document.createElement("div");
          metrics.className = "trial-chart-metrics";
          points.forEach(function (point) {
            var metric = document.createElement("span");
            metric.className = "trial-chart-metric";
            metric.innerHTML = '<strong>' + escapeHtml(shortChartLabel(point.label)) + '</strong><em>' + escapeHtml(formatChartValue(point.value)) + '</em>';
            metrics.appendChild(metric);
          });
          card.appendChild(metrics);

          var svgWrap = document.createElement("div");
          svgWrap.className = "trial-chart-svg-wrap";
          svgWrap.innerHTML = '<svg viewBox="0 0 ' + width + ' ' + height + '" role="img" aria-label="' + escapeHtml(chart.title || "Graphique") + '">' +
            grid +
            '<line class="trial-chart-axis" x1="' + padLeft + '" x2="' + (width - padRight) + '" y1="' + baseline + '" y2="' + baseline + '"></line>' +
            '<path class="trial-chart-area" d="' + area + '"></path>' +
            '<path class="trial-chart-line" d="' + path + '"></path>' +
            circles +
            '</svg>';
          card.appendChild(svgWrap);

          var xLabels = document.createElement("div");
          xLabels.className = "trial-chart-labels";
          points.forEach(function (point) {
            var label = document.createElement("span");
            label.textContent = shortChartLabel(point.label);
            xLabels.appendChild(label);
          });
          card.appendChild(xLabels);

          var tooltip = document.createElement("div");
          tooltip.className = "trial-chart-tooltip";
          card.appendChild(tooltip);

          svgWrap.addEventListener("mousemove", function (event) {
            var target = event.target.closest ? event.target.closest(".trial-chart-hover") : null;
            if (!target) {
              tooltip.classList.remove("is-visible");
              return;
            }
            tooltip.textContent = target.getAttribute("data-tooltip") || "";
            tooltip.classList.add("is-visible");
            var cardRect = card.getBoundingClientRect();
            tooltip.style.left = Math.min(event.clientX - cardRect.left + 12, cardRect.width - 150) + "px";
            tooltip.style.top = Math.max(event.clientY - cardRect.top - 42, 12) + "px";
          });

          svgWrap.addEventListener("mouseleave", function () {
            tooltip.classList.remove("is-visible");
          });

          return card;
        }

        function appendSourceLinks(target, sources) {
          if (!Array.isArray(sources) || sources.length === 0) return;
          var wrap = document.createElement("div");
          wrap.className = "trial-source-links";
          var title = document.createElement("span");
          title.textContent = "Sources";
          wrap.appendChild(title);
          sources.slice(0, 5).forEach(function (source) {
            if (!source || !source.url) return;
            var link = document.createElement("a");
            link.href = source.url;
            link.target = "_blank";
            link.rel = "noopener noreferrer";
            link.textContent = source.label || source.url;
            wrap.appendChild(link);
          });
          target.appendChild(wrap);
        }

        function appendChartMessage(chart) {
          var chartElement = createChartElement(chart);
          if (!chartElement) return;
          var item = document.createElement("div");
          item.className = "trial-chat-message trial-chat-message-assistant trial-chart-message";
          item.appendChild(chartElement);
          chatMessages.appendChild(item);
          chatMessages.scrollTop = chatMessages.scrollHeight;
        }

        function streamAssistantReply(target, text) {
          return new Promise(function (resolve) {
            var content = String(text || "");
            var index = 0;
            var step = content.length > 900 ? 5 : 3;
            target.classList.add("is-streaming");

            function tick() {
              index = Math.min(index + step, content.length);
              target.innerHTML = renderTrialReply(content.slice(0, index));
              chatMessages.scrollTop = chatMessages.scrollHeight;
              if (index < content.length) {
                window.setTimeout(tick, 12);
              } else {
                target.classList.remove("is-streaming");
                resolve();
              }
            }

            tick();
          });
        }

        function resizeTextarea() {
          textarea.style.height = "auto";
          textarea.style.height = Math.min(textarea.scrollHeight, 96) + "px";
        }

        function resizeModalTextarea() {
          modalTextarea.style.height = "auto";
          modalTextarea.style.height = Math.min(modalTextarea.scrollHeight, 92) + "px";
        }

        async function submitTrial(preset) {
          var message = (preset || (!chatWindow.hidden ? modalTextarea.value : textarea.value) || "").trim();
          if (!message) return;

          setLoading(true);
          responseBox.hidden = true;
          openChatWindow();
          appendChatMessage("user", message, false);
          var assistantBubble = appendChatMessage("assistant", "Recherche web activée. MindState Reasoner prépare une réponse...", true);

          try {
            var res = await fetch(apiBase + "/public-trial/chat", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                message: message,
                session_id: localStorage.getItem(sessionKey)
              })
            });

            var data = await res.json().catch(function () { return {}; });
            if (!res.ok) {
              throw new Error(data.detail || "Essai temporairement indisponible.");
            }

            localStorage.setItem(sessionKey, data.session_id);
            textarea.value = "";
            modalTextarea.value = "";
            resizeTextarea();
            resizeModalTextarea();
            assistantBubble.parentElement.classList.remove("is-loading");
            assistantBubble.innerHTML = "";
            await streamAssistantReply(assistantBubble, data.reply || "");
            appendSourceLinks(assistantBubble, data.sources);
            appendChartMessage(data.chart);
          } catch (err) {
            assistantBubble.parentElement.classList.remove("is-loading");
            assistantBubble.parentElement.classList.add("is-error");
            assistantBubble.textContent = err && err.message ? err.message : "Essai temporairement indisponible.";
          } finally {
            setLoading(false);
          }
        }

        textarea.addEventListener("input", resizeTextarea);
        textarea.addEventListener("keydown", function (event) {
          if (event.key === "Enter" && !event.shiftKey) {
            event.preventDefault();
            submitTrial();
          }
        });
        send.addEventListener("click", function () { submitTrial(); });
        modalTextarea.addEventListener("input", resizeModalTextarea);
        modalTextarea.addEventListener("keydown", function (event) {
          if (event.key === "Enter" && !event.shiftKey) {
            event.preventDefault();
            submitTrial();
          }
        });
        modalSend.addEventListener("click", function () { submitTrial(); });
        chatWindow.addEventListener("click", function (event) {
          if (event.target === chatWindow) {
            chatWindow.classList.remove("is-open");
            document.body.classList.remove("trial-chat-open");
            chatWindow.hidden = true;
          }
        });
          if (chatClose) {
          chatClose.addEventListener("click", function () {
            chatWindow.classList.remove("is-open");
            document.body.classList.remove("trial-chat-open");
            chatWindow.hidden = true;
          });
        }
        quickPrompts.forEach(function (button) {
          button.addEventListener("click", function () {
            textarea.value = button.getAttribute("data-trial-prompt") || "";
            resizeTextarea();
            submitTrial(textarea.value);
          });
        });
      })();
    </script>

    </#if>
</@layout.registrationLayout>
