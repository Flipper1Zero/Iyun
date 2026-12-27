// chavruta page: private study groups with invite links, live messages over server-sent events, member presence, and the live follow/lead controls, it relies on the sync client (window.IYUN_CLOUD) and the sync server, when the server is down, the page shows a notice instead of the app
(function () {
  'use strict';
  var cloud = window.IYUN_CLOUD,
    $ = function (id) {
      return document.getElementById(id);
    };
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  // a new toast replaces the old one and restarts the hide timer
  var toastTimer;
  function toast(msg) {
    var t = $('toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      t.classList.remove('show');
    }, 2400);
  }
  var rooms = [],
    current = null,
    members = [],
    // ids of messages already drawn in the open room, the history load and the live stream can both deliver the same message, so this keeps it to one copy
    seen = {},
    unread = {},
    lastLive = null,
    baseTitle = document.title;
  if (!cloud) return;

  // sign-in gate, it covers the app until the user can use it
  function showGate(message, withForm) {
    $('gate').hidden = false;
    $('app').hidden = true;
    $('gateMsg').textContent = message;
    $('authForm').hidden = !withForm;
  }
  var signup = false;
  function paintAuth() {
    $('authTitle').textContent = signup ? 'Create an account' : 'Sign in';
    $('nameRow').hidden = !signup;
    $('ageRow').hidden = !signup;
    $('aAge').required = signup;
    $('aSubmit').textContent = signup ? 'Create account' : 'Sign in';
    $('aSwitch').textContent = signup ? 'I already have an account' : 'Create an account';
    // password managers use this hint to decide whether to offer a saved or a new password
    $('aPw').autocomplete = signup ? 'new-password' : 'current-password';
  }
  $('aSwitch').addEventListener('click', function () {
    signup = !signup;
    paintAuth();
  });
  $('authForm').addEventListener('submit', function (e) {
    e.preventDefault();
    var msg = $('aMsg');
    msg.textContent = 'One moment…';
    $('aSubmit').disabled = true;
    var p = signup
      ? cloud.signUp(
          $('aName').value.trim(),
          $('aEmail').value.trim(),
          $('aPw').value,
          $('aAge').checked
        )
      : cloud.signIn($('aEmail').value.trim(), $('aPw').value);
    p.then(function () {
      // reload so the whole page starts over as a signed-in user
      location.reload();
    }).catch(function (err) {
      msg.textContent = err.message;
      $('aSubmit').disabled = false;
    });
  });

  // rooms (the group list in the side panel) fetches the list and opens one room, preference order: the room asked for, the room open before, the room remembered for this tab, the room used for live
  // only the newest answer is used, an older one still on its way would take a new group off the list again
  var listRun = 0,
    listNow = null;
  // an answer that a newer request has overtaken waits for that one, so whoever asked goes on with a list that is there (joining by a link asks twice: for the join itself and for the news of it)
  function fetchRooms() {
    var run = ++listRun;
    listNow = cloud.request('rooms').then(function (r) {
      if (run !== listRun) return listNow;
      rooms = r.rooms;
      paintRooms();
    });
    return listNow;
  }
  // a search or filter left on would hide the group that was just made or joined
  function clearFilters() {
    $('roomSearch').value = '';
    $('roomKind').value = 'all';
  }
  function loadRooms(selectId) {
    return fetchRooms().then(function () {
      var want =
        selectId ||
        (current && current.id) ||
        sessionStorage.getItem('iyun.chav.room') ||
        cloud.liveRoom();
      var pick =
        rooms.filter(function (x) {
          return x.id === want;
        })[0] || rooms[0];
      if (pick) select(pick.id);
      else {
        current = null;
        $('room').hidden = true;
        $('empty').hidden = false;
      }
    });
  }
  function paintRooms() {
    var box = $('rooms');
    box.replaceChildren();
    var q=$('roomSearch').value.trim().toLowerCase(),kind=$('roomKind').value;
    var visible=rooms.filter(r=>(!q||r.name.toLowerCase().includes(q))&&(kind==='all'||(r.mode==='class'?'class':'open')===kind));
    if(!visible.length)box.append(el('p','muted small','No matching groups.'));
    visible.forEach(function (r) {
      var b = el('button', 'room-item');
      b.type = 'button';
      b.setAttribute('aria-current', String(!!current && current.id === r.id));
      var label = el('span', null, r.name);
      if (unread[r.id]) label.appendChild(el('span', 'badge', String(unread[r.id])));
      b.append(
        label,
        el(
          'small',
          null,
          (r.mode === 'class' ? 'classroom · ' : '') +
            r.role +
            ' · ' +
            r.members +
            ' member' +
            (r.members === 1 ? '' : 's') +
            (cloud.liveRoom() === r.id ? ' · used for Live' : '')
        )
      );
      b.addEventListener('click', function () {
        select(r.id);
      });
      box.appendChild(b);
    });
  }
  $('roomSearch').oninput=$('roomKind').onchange=paintRooms;
  document.querySelectorAll('[data-room-view]').forEach(b=>b.onclick=()=>{
    var view=b.dataset.roomView;
    $('roomDiscussionView').hidden=view!=='discussion';
    $('roomMemberView').hidden=view!=='members';
    $('roomShiurView').hidden=view!=='shiur';
    document.querySelectorAll('[data-room-view]').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));
  });
  [['newName', 'createBtn'], ['joinCode', 'joinBtn']].forEach(function (pair) {
    $(pair[0]).addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && !e.isComposing && !e.repeat) $(pair[1]).click();
    });
  });
  $('createBtn').addEventListener('click', function () {
    var n = $('newName').value.trim();
    if (!n) return;
    cloud
      .request('rooms', {
        method: 'POST',
        body: JSON.stringify({ name: n, mode: $('classMode').checked ? 'class' : 'open' }),
      })
      .then(function (r) {
        $('newName').value = '';
        // the answer to the create says all the list needs, so the group is there before the list is asked for again
        listRun++;
        rooms = [Object.assign({ role: 'owner', members: 1 }, r.room)].concat(rooms.filter(function (x) {
          return x.id !== r.room.id;
        }));
        clearFilters();
        select(r.room.id);
        $('sideMsg').textContent = 'Group created.';
        fetchRooms().catch(function () {});
      })
      .catch(function (e) {
        $('sideMsg').textContent = e.message;
      });
  });
  function join(code) {
    return cloud
      .request('rooms/join', { method: 'POST', body: JSON.stringify({ code: code }) })
      .then(function (r) {
        $('joinCode').value = '';
        clearFilters();
        return loadRooms(r.room.id).then(function () {
          $('sideMsg').textContent = 'Joined “' + r.room.name + '”.';
        });
      });
  }
  $('rotateBtn').addEventListener('click', function () {
    if (!current) return;
    if (
      !confirm('Replace the invite code? The old code and link stop working. Current members stay.')
    )
      return;
    cloud
      .request('rooms/' + current.id + '/code', { method: 'POST' })
      .then(function (r) {
        current.code = r.code;
        $('inviteCode').textContent = 'Invite code: ' + current.code;
        $('roomMsg').textContent = 'New invite code ready.';
      })
      .catch(function (e) {
        $('roomMsg').textContent = e.message;
      });
  });
  $('joinBtn').addEventListener('click', function () {
    var c = $('joinCode').value.trim();
    if (c)
      join(c).catch(function (e) {
        $('sideMsg').textContent = e.message;
      });
  });

  // one open room
  function select(id) {
    current = rooms.filter(function (r) {
      return r.id === id;
    })[0];
    if (!current) return;
    try {
      sessionStorage.setItem('iyun.chav.room', id);
    } catch (e) {
      // storage can be blocked (private windows), the remembered room is only a convenience
    }
    unread[id] = 0;
    // message ids are only unique within a room, so forget the ones from the last room
    seen = {};
    paintRooms();
    $('empty').hidden = true;
    $('room').hidden = false;
    $('roomName').textContent = current.name;
    $('inviteCode').textContent = 'Invite code: ' + current.code;
    $('renameBtn').hidden = current.role !== 'owner';
    $('rotateBtn').hidden = current.role !== 'owner';
    paintClassMode();
    $('leaveBtn').textContent = current.role === 'owner' ? 'Delete group' : 'Leave';
    cloud.setLiveRoom(id);
    paintRooms();
    paintMode();
    loadMembers();
    loadMessages();
    // shiur-room.js draws the questions, assignments + recap for this room
    window.dispatchEvent(new CustomEvent('iyun:roomselect', { detail: { room: current } }));
  }
  // a closed classroom: students only read the teacher's posts (they ask through the question queue), and are told what is hidden
  function paintClassMode() {
    var closed = current && current.mode === 'class',
      student = closed && current.role !== 'owner' && current.role !== 'coteacher';
    $('classNote').hidden = !closed;
    // only the teacher leads: a student in a closed class is not offered "Lead the group"
    $('leadOpt').hidden = !!student;
    $('classNote').textContent = closed
      ? student
        ? 'Closed classroom. Only the teacher posts here, and you see only the teacher and yourself. Ask a question below and only the teacher sees it.'
        : 'Closed classroom. Students see only you and their own questions, cannot post, and cannot see who else is online.'
      : '';
    $('composer').hidden = !!student;
  }
  // a failed member refresh is not worth an error message, the next refresh retries
  function loadMembers() {
    if (!current) return;
    var rid = current.id;
    cloud
      .request('rooms/' + rid + '/members')
      .then(function (r) {
        // the user may have switched rooms while the request was in flight
        if (!current || current.id !== rid) return;
        members = r.members;
        // a student's list is only the teacher + themself in a closed classroom, so say how many are in the class
        current.count = r.count;
        paintMembers();
      })
      .catch(function () {});
  }
  function paintMembers() {
    var box = $('members');
    box.replaceChildren();
    members.forEach(function (m) {
      var online = m.online || (cloud.user && m.id === cloud.user.id);
      var s = el('span');
      s.appendChild(el('span', 'dot' + (online ? ' on' : '')));
      s.appendChild(
        document.createTextNode(
          m.name +
            (m.role === 'owner' ? ' (owner)' : m.role === 'coteacher' ? ' (co-teacher)' : '') +
            (cloud.user && m.id === cloud.user.id ? ' (you)' : '')
        )
      );
      s.title = online ? 'Online' : 'Offline';
      // a teacher removes students, only the owner removes a co-teacher
      if (
        m.role !== 'owner' &&
        (current.role === 'owner' || (current.role === 'coteacher' && m.role === 'member'))
      )
        s.appendChild(removeMemberButton(m));
      // the owner of a closed classroom can make a member a co-teacher (where the site allows it) or a plain member again
      if (
        current.role === 'owner' &&
        current.mode === 'class' &&
        m.role !== 'owner' &&
        (m.role === 'coteacher' || cloud.coTeachers)
      )
        s.appendChild(roleButton(m));
      box.appendChild(s);
    });
    if (
      current.mode === 'class' &&
      current.role !== 'owner' &&
      current.role !== 'coteacher' &&
      current.count
    )
      box.appendChild(
        el(
          'span',
          'muted',
          current.count +
            ' people in this class. You see only the teacher and yourself: other students are not shown to each other.'
        )
      );
  }
  // owner-only control that makes a member a co-teacher, or a plain member again
  function roleButton(m) {
    var b = el(
      'button',
      'role-btn',
      m.role === 'coteacher' ? 'Make a plain member' : 'Make co-teacher'
    );
    b.type = 'button';
    b.style.cssText =
      'margin-left:6px;background:none;border:0;color:var(--pg-accent);cursor:pointer;text-decoration:underline';
    b.addEventListener('click', function () {
      var role = m.role === 'coteacher' ? 'member' : 'coteacher';
      if (
        role === 'coteacher' &&
        !confirm(
          m.name +
            ' will be able to post, see every question and everyone who shared progress, and remove students. Make them a co-teacher?'
        )
      )
        return;
      cloud
        .request('rooms/' + current.id + '/members/' + m.id + '/role', {
          method: 'POST',
          body: JSON.stringify({ role: role }),
        })
        .then(function () {
          toast(
            role === 'coteacher'
              ? m.name + ' is now a co-teacher.'
              : m.name + ' is a plain member again.'
          );
          loadMembers();
        })
        .catch(function (e) {
          toast(e.message);
        });
    });
    return b;
  }
  // owner-only control that removes a member after a confirmation
  function removeMemberButton(m) {
    var rm = el('button', null, '✕');
    rm.type = 'button';
    rm.setAttribute('aria-label', 'Remove ' + m.name);
    rm.style.cssText = 'margin-left:6px;background:none;border:0;color:#ff9a9a;cursor:pointer';
    rm.addEventListener('click', function () {
      if (confirm('Remove ' + m.name + ' from the group?'))
        cloud
          .request('rooms/' + current.id + '/members/' + m.id, { method: 'DELETE' })
          .then(function () {
            loadMembers();
            loadRooms();
          })
          .catch(function (e) {
            toast(e.message);
          });
    });
    return rm;
  }

  // messages draws one message, skipping ones already shown and ones outside the reference filter, the log only scrolls itself when the reader is already near the bottom, so reading older messages is not interrupted
  function addMessage(m, stick) {
    if (seen[m.id]) return;
    seen[m.id] = true;
    var filter = $('filterRef').value.trim().toLowerCase();
    if (filter && (m.ref || '').toLowerCase().indexOf(filter) < 0) return;
    var log = $('log'),
      near = log.scrollHeight - log.scrollTop - log.clientHeight < 80;
    log.appendChild(buildMessage(m));
    if (stick || near) log.scrollTop = log.scrollHeight;
  }
  // message text is added as a text node, never as html, so a message cannot inject markup
  function buildMessage(m) {
    var mine = cloud.user && (m.userId ? m.userId === cloud.user.id : m.name === cloud.user.name);
    var box = el('div', 'msg' + (mine ? ' mine' : '')),
      who = el(
        'div',
        'who',
        (mine ? 'You' : m.name) +
          ' · ' +
          new Date(m.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      );
    var bubble = el('div', 'bubble');
    if (m.ref) bubble.appendChild(el('span', 'ref', m.ref));
    bubble.appendChild(document.createTextNode(m.body));
    box.append(who, bubble);
    return box;
  }
  // rebuilds the log from the server, the reference filter is applied in addMessage
  function loadMessages() {
    if (!current) return;
    var rid = current.id;
    $('log').replaceChildren();
    seen = {};
    cloud
      .request('rooms/' + rid + '/messages')
      .then(function (r) {
        if (!current || current.id !== rid) return;
        if (!r.messages.length)
          $('log').appendChild(el('p', 'muted small', 'No messages yet. Say hello.'));
        else
          r.messages.forEach(function (m) {
            addMessage(m, true);
          });
      })
      .catch(function (e) {
        $('roomMsg').textContent = e.message;
      });
  }
  $('filterRef').addEventListener('input', loadMessages);
  $('composer').addEventListener('submit', function (e) {
    e.preventDefault();
    var body = $('msgInput').value.trim();
    if (!body || !current) return;
    $('roomMsg').textContent = '';
    cloud
      .request('rooms/' + current.id + '/messages', {
        method: 'POST',
        body: JSON.stringify({ ref: $('refInput').value.trim(), body: body }),
      })
      .then(function (r) {
        $('msgInput').value = '';
        // the live stream may already have delivered this message, draw it only if it is missing
        if (!seen[r.message.id]) {
          var empty = $('log').querySelector('p.muted');
          if (empty) empty.remove();
          addMessage(r.message, true);
        }
      })
      .catch(function (err) {
        $('roomMsg').textContent = err.message;
      });
  });
  // enter sends and shift+enter starts a new line, the isComposing check keeps ime input (for example japanese or chinese) from sending a half-finished word
  $('msgInput').addEventListener('keydown', function (e) {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
      e.preventDefault();
      $('composer').requestSubmit();
    }
  });

  // room actions
  $('inviteBtn').addEventListener('click', function () {
    var link = location.origin + '/chavruta.html?join=' + encodeURIComponent(current.code);
    // clipboard access is not always allowed (it needs a secure page and permission), so when the copy fails the link itself is shown instead
    (navigator.clipboard ? navigator.clipboard.writeText(link) : Promise.reject()).then(
      function () {
        toast('Invite link copied');
      },
      function () {
        toast(link);
      }
    );
  });
  $('renameBtn').addEventListener('click', function () {
    var n = prompt('New group name', current.name);
    if (n && n.trim())
      cloud
        .request('rooms/' + current.id, {
          method: 'PATCH',
          body: JSON.stringify({ name: n.trim() }),
        })
        .then(function () {
          return loadRooms(current.id);
        })
        .catch(function (e) {
          toast(e.message);
        });
  });
  // owners delete the whole group, other members only leave it
  $('leaveBtn').addEventListener('click', function () {
    var owner = current.role === 'owner';
    if (
      !confirm(
        owner
          ? 'Delete “' + current.name + '” and all its messages for everyone?'
          : 'Leave “' + current.name + '”?'
      )
    )
      return;
    var p = owner
      ? cloud.request('rooms/' + current.id, { method: 'DELETE' })
      : cloud.request('rooms/' + current.id + '/members/' + cloud.user.id, { method: 'DELETE' });
    p.then(function () {
      if (cloud.liveRoom() === current.id) {
        cloud.setLiveRoom('');
        cloud.setLiveMode('off');
      }
      current = null;
      return loadRooms();
    }).catch(function (e) {
      toast(e.message);
    });
  });

  // live
  function paintMode() {
    document.querySelectorAll('input[name=mode]').forEach(function (r) {
      r.checked = r.value === cloud.liveMode();
    });
  }
  function liveModeMessage(mode) {
    if (mode === 'off') return 'Live is off in this tab.';
    if (mode === 'follow') return 'Following: open a reader and you will move with the group.';
    return 'Leading: your place is shared when you move in a reader.';
  }
  // live is tied to the room that is open when the mode is picked
  document.querySelectorAll('input[name=mode]').forEach(function (r) {
    r.addEventListener('change', function () {
      if (r.checked) {
        cloud.setLiveRoom(current.id);
        cloud.setLiveMode(r.value);
        toast(liveModeMessage(r.value));
      }
    });
  });
  // shows the most recent live position that another member sent
  function paintBanner() {
    var b = $('liveBanner');
    if (!lastLive) {
      b.hidden = true;
      return;
    }
    b.hidden = false;
    b.replaceChildren();
    b.appendChild(el('strong', null, lastLive.from || 'A member'));
    b.appendChild(document.createTextNode(' is at ' + lastLive.ref + '. '));
    // only reader pages can be opened from here, any other url stays plain text
    if (lastLive.url && /^(book|gemara)\.html\?/.test(lastLive.url)) {
      var link = el('a', null, 'Open and follow →');
      link.href = lastLive.url;
      b.appendChild(link);
    }
  }
  window.addEventListener('iyun:cloudlive', function (e) {
    var detail = e.detail;
    // skip our own live moves, we already know where we are
    if (
      current &&
      detail.roomId === current.id &&
      (!cloud.user || detail.fromId !== cloud.user.id)
    ) {
      lastLive = detail;
      paintBanner();
    }
  });

  // real-time events
  window.addEventListener('iyun:cloudmessage', function (e) {
    var d = e.detail;
    if (!d || !d.message) return;
    if (current && d.roomId === current.id) {
      var empty = $('log').querySelector('p.muted');
      if (empty) empty.remove();
      addMessage(d.message, false);
      // in a background tab the title shows the unread count, so the user sees it on return
      if (document.hidden) {
        unread[d.roomId] = (unread[d.roomId] || 0) + 1;
        document.title = '(' + unread[d.roomId] + ') ' + baseTitle;
      }
    } else {
      // messages for other rooms only add a badge to the room list
      unread[d.roomId] = (unread[d.roomId] || 0) + 1;
      paintRooms();
    }
  });
  window.addEventListener('iyun:cloudpresence', function (e) {
    members.forEach(function (m) {
      if (m.id === e.detail.userId) m.online = !!e.detail.online;
    });
    if (current) paintMembers();
  });
  // the room we were in is gone, so the list has to be reloaded
  window.addEventListener('iyun:roomgone', function () {
    loadRooms();
  });
  // someone joined or left a group we share: refresh the member list and the counts
  window.addEventListener('iyun:roomchange', function (e) {
    if (current && e.detail.roomId === current.id) loadMembers();
    fetchRooms().catch(function () {});
  });
  // coming back to the tab means the user has seen the open room, so clear its unread state
  document.addEventListener('visibilitychange', function () {
    if (!document.hidden) {
      document.title = baseTitle;
      if (current) {
        unread[current.id] = 0;
        paintRooms();
        loadMembers();
      }
    }
  });
  // polls the member list while the tab is visible, in case a presence event was missed
  setInterval(function () {
    if (!document.hidden) loadMembers();
  }, 45000);

  // start: pick the right gate, or open the app
  cloud.ready.then(function (status) {
    if (!status.available) {
      showGate(
        'Groups, live messages and presence are not available right now. Reading, notes and the study tools still work.',
        false
      );
      return;
    }
    var invite = new URLSearchParams(location.search).get('join');
    if (!status.user) {
      showGate(
        invite
          ? 'You were invited to a study group. Sign in or create an account to join it.'
          : 'Sign in to study with others. Reading and notes never need an account.',
        true
      );
      paintAuth();
      return;
    }
    $('gate').hidden = true;
    $('app').hidden = false;
    // who is signed in, and the way out (it used to be on the home page only)
    var who = $('whoLine');
    who.textContent = 'Signed in as ' + cloud.user.name + '. ';
    var out = document.createElement('button');
    out.type = 'button';
    out.className = 'btn secondary';
    out.textContent = 'Sign out';
    out.addEventListener('click', function () {
      cloud.signOut();
    });
    who.appendChild(out);
    // closed classrooms only show up where the site has turned them on a student does not create classrooms; someone who has not said, or a rebbe, sees the option
    var role = '';
    try {
      var raw = localStorage.getItem('iyun.profile.role') || '';
      try {
        role = String(JSON.parse(raw) || '');
      } catch (e) {
        role = raw;
      }
    } catch (e) {}
    $('classOpt').hidden = !cloud.classrooms || role === 'student';
    $('classCollectNote').hidden = !cloud.classrooms;
    var startup = loadRooms();
    // join only after the room list has loaded, then drop ?join= so a reload does not join again
    if (invite)
      startup = startup
        .then(function () {
          return join(invite);
        })
        .then(function () {
          history.replaceState(null, '', 'chavruta.html');
        })
        .catch(function (e) {
          $('sideMsg').textContent = e.message;
        });
  });
})();
