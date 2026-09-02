(this.webpackJsonpplushify=this.webpackJsonpplushify||[]).push([[0], {
  
  193:function(e,t,n) {
    
    
  }
  ,201:function(e,t,n) {
    
    
  }
  ,202:function(e,t,n) {
    
    
  }
  ,204:function(e,t,n) {
    
    
  }
  ,205:function(e,t,n) {
    
    
  }
  ,206:function(e,t,n) {
    
    
  }
  ,208:function(e,t,n) {
    
    
  }
  ,209:function(e,t,n) {
    
    
  }
  ,210:function(e,t,n) {
    
    
  }
  ,211:function(e,t,n) {
    
    
  }
  ,212:function(e,t,n) {
    
    
  }
  ,213:function(e,t,n) {
    
    
  }
  ,214:function(e,t,n) {
    
    
  }
  ,215:function(e,t,n) {
    
    
  }
  ,216:function(e,t,n) {
    
    
  }
  ,217:function(e,t,n) {
    
    
  }
  ,218:function(e,t,n) {
    
    
  }
  ,219:function(e,t,n) {
    
    
  }
  ,220:function(e,t,n) {
    
    "use strict";
    n.r(t);
    var r=n(1),a=n.n(r),i=n(35),s=n.n(i),o=n(2),c=n(4),l=n(5),u=n(6),h=n(17),d=n.n(h),p=n(24),f=n(113),j=n.n(f),m=n(253),b=n(238),v=n(254),g=n(240),x=n(245),O=n(221),y=n(80),w=n(255),C=n(22),k=n(52),M=n(256),P=n(174),I=n(153),S=n(12),z=n(25),A=n(19),N=n(248),E=n(13);
    var L=function(e) {
      
      Object(l.a)(n,e);
      var t=Object(u.a)(n);
      function n(e) {
        
        var r;
        return Object(o.a)(this,n),(r=t.call(this,e)).light=new E.a(e.color),e.controls.scene.add(r.light),r
      }
      return Object(c.a)(n,[ {
        
        key:"render",value:function() {
          
          return null
        }
        
      }
      ]),n
    }
    (r.Component);
    L.defaultProps= {
      
      color:5263440
    }
    ;
    var D=function(e) {
      
      Object(l.a)(n,e);
      var t=Object(u.a)(n);
      function n(e) {
        
        var r;
        return Object(o.a)(this,n),(r=t.call(this,e)).light=new E.c(e.color),r.light.position.set(e.position[0],e.position[1],e.position[2]),e.controls.scene.add(r.light),r
      }
      return Object(c.a)(n,[ {
        
        key:"render",value:function() {
          
          return null
        }
        
      }
      ]),n
    }
    (r.Component);
    D.defaultProps= {
      
      color:16772829,position:[0,1,0]
    }
    ;
    var F=function(e) {
      
      Object(l.a)(n,e);
      var t=Object(u.a)(n);
      function n() {
        
        return Object(o.a)(this,n),t.apply(this,arguments)
      }
      return Object(c.a)(n,[ {
        
        key:"render",value:function() {
          
          var e=this,t=this.props,n=t.plushie.nodes;
          if(n!==this.nodes) {
            
            this.nodes=n,this.mesh&&t.controls.scene.remove(this.mesh);
            var r=t.plushie,a=new E.b,i=r.nodes.map((function(e) {
              
              return[e[0]-.5,e[1]-.5,e[2]-.5]
            }
            )),s=r.faces.map((function(e) {
              
              var t=e.nodes;
              return[t[0],t[1],t[2]]
            }
            )),o=i.map((function() {
              
              return[.6,.6,.6]
            }
            )),c=r.faces.map((function(e) {
              
              return e.patternCoordinateIdx.map((function(e) {
                
                var t=r.patternCoordinates[e];
                return[t[0],t[1]]
              }
              ))
            }
            ));
            a.setIndex(s.flat()),a.setAttribute("position",new E.f(i.flat(),3)),a.setAttribute("color",new E.f(o.flat(),3)),a.computeVertexNormals();
            var l=a.toNonIndexed();
            l.setAttribute("uv",new E.f(c.flat(2),2));
            var u=new E.h( {
              
              color:11184810
            }
            );
            u.side=E.d,u.vertexColors=!0,this.mesh=new E.g(l,u),this.updateFcts=t.modules.map((function(n) {
              
              return n&&n(r,e.mesh,t.controls)
            }
            )),t.controls.scene.add(this.mesh)
          }
          return this.updateFcts.forEach((function(t) {
            
            t&&t(e.props.plushie,e.mesh,e.props.controls)
          }
          )),t.controls.renderer.render(t.controls.scene,t.controls.camera),null
        }
        
      }
      ]),n
    }
    (r.Component);
    F.defaultProps= {
      
      modules:[]
    }
    ;
    var R=[];
    n(193);
    var T=n(0),U=function(e) {
      
      Object(l.a)(n,e);
      var t=Object(u.a)(n);
      function n(e) {
        
        var r,a;
        return Object(o.a)(this,n),(r=t.call(this,e)).updateViewport=function() {
          
          var e=r.container,t=r.controls,n=t.scene,a=t.camera,i=t.renderer;
          e.removeChild(i.domElement),a.aspect=e.clientWidth/ e.clientHeight,a.updateProjectionMatrix(),i.setSize(e.clientWidth,e.clientHeight),e.appendChild(i.domElement),i.render(n,a)
        }
        ,"side"===e.view?(a=new E.i(-.5,.5,.5,-.5,.01,100)).position.x=-2:"front"===e.view?(a=new E.i(-.5,.5,.5,-.5,.01,100)).position.z=2:((a=new E.j(45,1,.01,100)).position.x=-1.4,a.position.y=.2),a.lookAt(new E.p(0,0,0)),r.controls= {
          
          scene:new E.l,camera:a,renderer:R.pop()||new E.q( {
            
            antialias:!0
          }
          ),onDestruction:[]
        }
        ,r.controls.renderer.setClearColor(16777215,1),r.resizeObserver=new ResizeObserver(r.updateViewport),r.state= {
          
          error:null
        }
        ,r
      }
      return Object(c.a)(n,[ {
        
        key:"componentDidMount",value:function() {
          
          this.container&&(this.container.appendChild(this.controls.renderer.domElement),this.updateViewport(),window.addEventListener("resize",this.updateViewport),this.resizeObserver.observe(this.container))
        }
        
      }
      , {
        
        key:"componentWillUnmount",value:function() {
          
          var e;
          window.removeEventListener("resize",this.updateViewport),this.resizeObserver.disconnect(),this.controls.onDestruction.forEach((function(e) {
            
            return e()
          }
          )),e=this.controls.renderer,R.push(e)
        }
        
      }
      , {
        
        key:"render",value:function() {
          
          var e=this;
          if(this.state.error) return Object(T.jsx)("div", {
            
            className:"model-container error",children:Object(T.jsxs)("div", {
              
              className:"content",children:[Object(T.jsx)("span", {
                
                children:"Something went wrong!"
              }
              ),Object(T.jsxs)("p", {
                
                children:["Please send the .obj or .plush file along with a short description of the problem to"," ",Object(T.jsx)("a", {
                  
                  target:"_blank",rel:"noopener noreferrer",href:"mailto:mail@plushify.net",children:"mail@plushify.net"
                }
                )," ","and I will have a look.",Object(T.jsx)("br", {
                  
                  
                }
                ),"You can also include this error information:"]
              }
              ),Object(T.jsx)("pre", {
                
                children:this.state.error.toString()
              }
              )]
            }
            )
          }
          );
          var t=this.controls,n=t.renderer,r=t.scene,i=t.camera,s=Object(T.jsx)("div", {
            
            className:"model-container",ref:function(t) {
              
              e.container=t
            }
            ,children:a.a.Children.map(this.props.children,(function(t) {
              
              return t&&a.a.cloneElement(t, {
                
                controls:e.controls
              }
              )
            }
            ))
          }
          );
          return n.render(r,i),s
        }
        
      }
      ],[ {
        
        key:"getDerivedStateFromError",value:function(e) {
          
          return {
            
            error:e
          }
          
        }
        
      }
      ]),n
    }
    (r.Component),W=function(e) {
      
      Object(l.a)(n,e);
      var t=Object(u.a)(n);
      function n(e) {
        
        var r;
        return Object(o.a)(this,n),(r=t.call(this,e)).setHovered=function() {
          
          return r.setState( {
            
            hovered:!0
          }
          )
        }
        ,r.setUnhovered=function() {
          
          return r.setState( {
            
            hovered:!1
          }
          )
        }
        ,r.updateRotation=function() {
          
          r.animation=window.requestAnimationFrame(r.updateRotation),r.setState( {
            
            rotation:(r.state.rotation+-.01*r.props.speed)%(2*Math.PI)
          }
          )
        }
        ,r.state= {
          
          rotation:-.6,hovered:!1
        }
        ,r
      }
      return Object(c.a)(n,[ {
        
        key:"componentDidMount",value:function() {
          
          this.animation=window.requestAnimationFrame(this.updateRotation),this.props.controls.renderer.domElement.addEventListener("mouseenter",this.setHovered),this.props.controls.renderer.domElement.addEventListener("mouseleave",this.setUnhovered)
        }
        
      }
      , {
        
        key:"componentWillUnmount",value:function() {
          
          window.cancelAnimationFrame(this.animation),this.props.controls.renderer.domElement.removeEventListener("mouseenter",this.setHovered),this.props.controls.renderer.domElement.removeEventListener("mouseleave",this.setUnhovered)
        }
        
      }
      , {
        
        key:"render",value:function() {
          
          var e=this,t=this.props.controls,n=t.renderer,r=t.scene,a=t.camera;
          return r.children.forEach((function(t) {
            
            t.rotation[e.props.axis]=e.state.rotation
          }
          )),n.render(r,a),null
        }
        
      }
      ]),n
    }
    (r.Component);
    W.defaultProps= {
      
      speed:1,axis:"y"
    }
    ;
    r.Component;
    var _=function(e) {
      
      Object(l.a)(n,e);
      var t=Object(u.a)(n);
      function n(e) {
        
        var r;
        return Object(o.a)(this,n),(r=t.call(this,e)).updateZoom=function(e) {
          
          r.props.disabled||r.setState((function(t) {
            
            var n=t.zoom;
            return {
              
              zoom:Math.max(n+-.001*e.wheelDelta,0)
            }
            
          }
          ))
        }
        ,r.startDrag=function(e) {
          
          var t=e.button,n=r.props.controls.renderer.domElement;
          0===t?n.addEventListener("mousemove",r.handleRotate):n.addEventListener("mousemove",r.handleDrag)
        }
        ,r.handleDrag=function(e) {
          
          var t=e.movementX,n=e.movementY;
          r.props.disabled||r.setState((function(e) {
            
            var r=e.offset,a=e.angleA,i=e.angleB,s= {
              
              
            }
            ,o=.002*e.zoom;
            return s.z=r.z+o*(-Math.cos(a)*t+Math.sin(a)*Math.cos(i)*n),s.x=r.x+o*(Math.sin(a)*t+Math.cos(a)*Math.cos(i)*n),s.y=r.y+o*-Math.sin(i)*n, {
              
              offset:s
            }
            
          }
          ))
        }
        ,r.handleRotate=function(e) {
          
          r.props.disabled||r.setState((function(t) {
            
            var n=t.angleA+.01*e.movementX,r=t.angleB+.01*e.movementY;
            return r=Math.min(-Number.EPSILON,Math.max(r,-Math.PI+Number.EPSILON)),n>Math.PI?n-=2*Math.PI:n<-Math.PI&&(n+=2*Math.PI), {
              
              angleA:n,angleB:r
            }
            
          }
          ))
        }
        ,r.stopDrag=function(e) {
          
          var t=e.button,n=r.props.controls.renderer.domElement;
          0===t?n.removeEventListener("mousemove",r.handleRotate):n.removeEventListener("mousemove",r.handleDrag)
        }
        ,r.state= {
          
          zoom:1.3,angleA:-.6,angleB:-1.5,offset: {
            
            x:0,y:0,z:0
          }
          
        }
        ,r
      }
      return Object(c.a)(n,[ {
        
        key:"componentDidMount",value:function() {
          
          this.props.controls.renderer.domElement.addEventListener("wheel",this.updateZoom),this.props.controls.renderer.domElement.addEventListener("mousedown",this.startDrag),this.props.controls.renderer.domElement.addEventListener("mouseup",this.stopDrag)
        }
        
      }
      , {
        
        key:"componentWillUnmount",value:function() {
          
          this.props.controls.renderer.domElement.removeEventListener("wheel",this.updateZoom),this.props.controls.renderer.domElement.removeEventListener("mousedown",this.startDrag),this.props.controls.renderer.domElement.removeEventListener("mouseup",this.stopDrag)
        }
        
      }
      , {
        
        key:"render",value:function() {
          
          var e=this.props.controls,t=e.renderer,n=e.scene,r=e.camera,a=this.state,i=a.zoom,s=a.angleA,o=a.angleB,c=a.offset;
          return r.position.z=i*Math.sin(s)*Math.sin(o)+c.z,r.position.x=i*Math.cos(s)*Math.sin(o)+c.x,r.position.y=i*Math.cos(o)+c.y,n.children.filter((function(e) {
            
            return e instanceof E.c
          }
          )).forEach((function(e) {
            
            e.position.z=Math.sin(s)*Math.sin(o),e.position.x=Math.cos(s)*Math.sin(o),e.position.y=1
          }
          )),r.lookAt(new E.p(c.x,c.y,c.z)),t.render(n,r),null
        }
        
      }
      ]),n
    }
    (r.Component);
    function V() {
      
      return function(e,t) {
        
        var n=t.geometry.getAttribute("color");
        e.pattern.forEach((function(t) {
          
          var r,a=function(e) {
            
            var t=/^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(e);
            return t?[parseInt(t[1],16)/ 255,parseInt(t[2],16)/ 255,parseInt(t[3],16)/ 255]:null
          }
          ((null===(r=e.color[t.color])||void 0===r?void 0:r.color)||e.color[0].color||"#999999");
          t.faces.forEach((function(e) {
            
            n.array[9*e]=a[0],n.array[9*e+1]=a[1],n.array[9*e+2]=a[2],n.array[9*e+3]=a[0],n.array[9*e+4]=a[1],n.array[9*e+5]=a[2],n.array[9*e+6]=a[0],n.array[9*e+7]=a[1],n.array[9*e+8]=a[2]
          }
          ))
        }
        )),n.needsUpdate=!0
      }
      
    }
    function B(e) {
      
      return function(t,n,r) {
        
        var a,i=new E.k,s=new E.o,o=r.renderer.domElement,c=0,l=!1;
        function u() {
          
          c=0,l=!0,e.mouseDown&&e.mouseDown(a,r)
        }
        function h() {
          
          l=!1,c<5&&e.click&&e.click(a,r),e.mouseUp&&e.mouseUp(a,r)
        }
        function d(t) {
          
          t.preventDefault(),l&&(c+=Math.abs(t.movementX)+Math.abs(t.movementY));
          var u=t.target.getBoundingClientRect();
          s.x=(t.clientX-u.left)/ o.clientWidth*2-1,s.y=-(t.clientY-u.top)/ o.clientHeight*2+1,i.setFromCamera(s,r.camera);
          var h=i.intersectObjects([n]);
          h.length>0?(e.hover&&e.hover(h[0],r),a=h[0]):(e.unhover&&e.unhover(r),a=void 0)
        }
        o.addEventListener("mousemove",d),o.addEventListener("mousedown",u),o.addEventListener("mouseup",h),r.onDestruction.push((function() {
          
          o.removeEventListener("mousemove",d),o.removeEventListener("mousedown",u),o.removeEventListener("mouseup",h)
        }
        ))
      }
      
    }
    var H=function(e) {
      
      Object(l.a)(n,e);
      var t=Object(u.a)(n);
      function n() {
        
        return Object(o.a)(this,n),t.apply(this,arguments)
      }
      return Object(c.a)(n,[ {
        
        key:"componentDidMount",value:function() {
          
          this.props.controls.renderer.domElement.setAttribute("tabIndex","0"),this.props.controls.renderer.domElement.addEventListener("keydown",this.props.handler)
        }
        
      }
      , {
        
        key:"componentWillUnmount",value:function() {
          
          this.props.controls.renderer.domElement.removeEventListener("keydown",this.props.handler)
        }
        
      }
      , {
        
        key:"render",value:function() {
          
          return null
        }
        
      }
      ]),n
    }
    (r.Component);
    E.m.lambert.fragmentShader=E.m.lambert.fragmentShader.replace("#include <color_fragment>","diffuseColor.rgb = vColor;\n#ifdef USE_MAP\ndiffuseColor.rgb = mix(vColor.rgb, texelColor.rgb, texelColor.a);\n#endif");
    var Y=2048;
    function $(e) {
      
      var t=document.createElement("canvas");
      t.setAttribute("width",Y),t.setAttribute("height",Y);
      var n=t.getContext("2d");
      return n.clearRect(0,0,Y,Y),e.forEach((function(e) {
        
        e.instances.forEach((function(t) {
          
          var r=e.width*t.scale*Y,a=e.height*t.scale*Y,i=t.x*Y,s=t.y*Y;
          n.save(),n.translate(i,s),t.mirror&&n.scale(-1,1),n.rotate(t.rotation),n.drawImage(e.node,-r/ 2,-a/ 2,r,a),n.restore()
        }
        ))
      }
      )),t
    }
    function q(e,t,n) {
      
      Promise.all(e.marking.map((function(e) {
        
        return new Promise((function(t) {
          
          var n=new Image,r=Object(z.a)(Object(z.a)( {
            
            
          }
          ,e), {
            
            
          }
          , {
            
            node:n
          }
          );
          n.addEventListener("load",(function() {
            
            return t(r)
          }
          )),n.src=e.img
        }
        ))
      }
      ))).then((function(e) {
        
        var r=$(e),a=new E.n(r);
        t.material.map=a,a.needsUpdate=!0,t.material.needsUpdate=!0,n.renderer.render(n.scene,n.camera)
      }
      ))
    }
    q.Immediate=function(e,t,n) {
      
      var r=$(e.marking),a=new E.n(r);
      t.material.map=a,a.needsUpdate=!0,t.material.needsUpdate=!0,n.renderer.render(n.scene,n.camera)
    }
    ;
    var X=function(e) {
      
      Object(l.a)(n,e);
      var t=Object(u.a)(n);
      function n(e) {
        
        var r;
        Object(o.a)(this,n),r=t.call(this,e);
        var a=new E.b,i=[[.1,-.4],[.1,.1],[.2,.1]],s=[].concat(i,Object(S.a)(i.map((function(e) {
          
          var t=Object(A.a)(e,2);
          return[-t[0],t[1]]
        }
        ))),[[0,.4]]).map((function(e) {
          
          var t=Object(A.a)(e,2);
          return[t[0],t[1],-.5]
        }
        )),c=s.map((function() {
          
          return[.3,.3,.3]
        }
        ));
        a.setIndex([[0,1,3],[3,1,4],[1,2,6],[4,1,6],[5,4,6]].flat()),a.setAttribute("position",new E.f(s.flat(),3)),a.setAttribute("color",new E.f(c.flat(),3)),a.computeVertexNormals();
        var l=new E.h( {
          
          color:11184810
        }
        );
        return l.vertexColors=E.e,l.side=E.d,r.mesh=new E.g(a,l),r.mesh.scale.set(1,1,1),r.mesh.rotation.set(Math.PI/ 2,0,0),r.mesh.position.set(0,-1,0),e.controls.scene.add(r.mesh),r
      }
      return Object(c.a)(n,[ {
        
        key:"componentWillUnmount",value:function() {
          
          var e=this.props.controls,t=e.renderer,n=e.scene,r=e.camera;
          n.remove(this.mesh),t.render(n,r)
        }
        
      }
      , {
        
        key:"render",value:function() {
          
          return null
        }
        
      }
      ]),n
    }
    (r.Component),G=n.p+"static/media/bug.cd8b68f5.svg";
    function J(e) {
      
      var t=e.error,n=e.model,a=e.isLoading,i=e.modelColors,s=e.handleFile,o=e.showArrow,c=Object(r.useState)(),l=Object(A.a)(c,2),u=l[0],h=l[1];
      return t?Object(T.jsx)("img", {
        
        src:G,alt:"Something went wrong"
      }
      ):!n&&a?Object(T.jsx)(m.a, {
        
        active:!0,inverted:!0,children:Object(T.jsx)(b.a, {
          
          inverted:!0,indeterminate:!0,children:"Processing File"
        }
        )
      }
      ):n?Object(T.jsxs)(U, {
        
        children:[Object(T.jsx)(L, {
          
          
        }
        ),Object(T.jsx)(D, {
          
          
        }
        ),Object(T.jsx)(F, {
          
          plushie:n,modules:[i]
        }
        ),o&&Object(T.jsx)(X, {
          
          
        }
        ),Object(T.jsx)(_, {
          
          
        }
        )]
      }
      ):Object(T.jsx)("div", {
        
        className:j()("dropZone", {
          
          active:u
        }
        ),onDragEnter:function() {
          
          return h(!0)
        }
        ,onDragLeave:function() {
          
          return h(!1)
        }
        ,onDragOver:function(e) {
          
          return e.preventDefault()
        }
        ,onDrop:function(e) {
          
          e.preventDefault();
          var t=e.dataTransfer.items;
          t&&s(t[0].getAsFile())
        }
        ,onClick:function() {
          
          var e=document.createElement("input");
          e.setAttribute("type","file"),e.setAttribute("accept",".obj"),e.addEventListener("change",(function() {
            
            s(e.files[0])
          }
          )),e.click()
        }
        ,children:Object(T.jsx)("span", {
          
          children:"Drop or Select your .obj file"
        }
        )
      }
      )
    }
    var Z=n(108),Q=n.n(Z);
    n(201);
    function K(e) {
      
      var t=e.error;
      return Object(T.jsxs)("div", {
        
        className:"Error",children:[Object(T.jsx)("h1", {
          
          children:"Something went wrong"
        }
        ),Object(T.jsx)("p", {
          
          children:"Unfortunately Plushify is unable to process this file. It looks like there is an additional criterion I don't know about yet."
        }
        ),Object(T.jsxs)("p", {
          
          children:["Please send the file you tried to upload to"," ",Object(T.jsx)("a", {
            
            target:"_blank",rel:"noopener noreferrer",href:"mailto:mail@plushify.net",children:"mail@plushify.net"
          }
          )," ","and I will have a look. You can also include this error information:"]
        }
        ),Object(T.jsx)("pre", {
          
          children:t
        }
        )]
      }
      )
    }
    function ee(e) {
      
      var t,n=e.criteria,a=e.hasModel,i=e.qualityViewActive,s=e.toggleQualityView,o=function(e) {
        
        if("number"!==typeof e) return"unknown";
        if(e<.2) return"true";
        if(e<1) return"warning";
        return"false"
      }
      (n.stretch.singleNumber),c=Object(r.useRef)();
      return Object(r.useEffect)((function() {
        
        c.current&&c.current.querySelectorAll(".criteriaList .warning,.false").forEach((function(e) {
          
          return e.setAttribute("open","true")
        }
        ))
      }
      ),[n]),Object(T.jsxs)("div", {
        
        className:"CriteriaList",children:[Object(T.jsxs)("p", {
          
          className:"text",children:["Your file needs to fulfill some criteria in order to be used for a plushie. Check out the"," ",Object(T.jsx)("a", {
            
            href:"/guide/preparation.html",target:"_blank",children:"Userguide"
          }
          )," ","to learn how to create a suitable model."]
        }
        ),Object(T.jsxs)("div", {
          
          className:"criteriaList",ref:c,children:[Object(T.jsxs)("details", {
            
            className:n.obj.toString(),children:[Object(T.jsx)("summary", {
              
              children:"Must be an .obj file"
            }
            ),Object(T.jsxs)("span", {
              
              className:"explanation",children:["An .obj file uses an open format to store information about the model. Plushify uses this format to import the 3D model of the plushie. Ensure that you"," ",Object(T.jsx)("a", {
                
                href:"https://docs.blender.org/manual/en/2.80/addons/io_scene_obj.html",target:"_blank",rel:"noopener noreferrer",children:"export the model as OBJ"
              }
              )," ","in your modeling software."]
            }
            )]
          }
          ),Object(T.jsxs)("details", {
            
            className:n.map.toString(),children:[Object(T.jsx)("summary", {
              
              children:"Must have a UV map"
            }
            ),Object(T.jsxs)("span", {
              
              className:"explanation",children:["A UV map is usually used to apply a texture to a model. Plushify uses the map as basis for the sewing pattern for the plushie. Ensure that you configure your modeling software to"," ",Object(T.jsx)("a", {
                
                href:"https://docs.blender.org/manual/en/2.80/addons/io_scene_obj.html#export",target:"_blank",rel:"noopener noreferrer",children:"include UVs when exporting"
              }
              )," ","the model."]
            }
            )]
          }
          ),Object(T.jsxs)("details", {
            
            className:n.tris.toString(),children:[Object(T.jsx)("summary", {
              
              children:"Must contain tris and quads only"
            }
            ),Object(T.jsxs)("span", {
              
              className:"explanation",children:["Plushify is using polygonal 3D models that consist of faces, edges and vertices. Some modeling tools allow the use of more than 4 vertices per face. Plushify supports a maximum of 4 vertices per face, so you have to"," ",Object(T.jsx)("a", {
                
                href:"https://docs.blender.org/manual/en/latest/modeling/meshes/editing/face/triangulate_faces.html",target:"_blank",rel:"noopener noreferrer",children:"triangulate the faces of your model"
              }
              )," ","before exporting."]
            }
            )]
          }
          ),Object(T.jsxs)("details", {
            
            className:n.single.toString(),children:[Object(T.jsx)("summary", {
              
              children:"Should contain a single mesh"
            }
            ),Object(T.jsx)("span", {
              
              className:"explanation",children:"While .obj files can contain multiple objects, it's recommended to have only one single mesh. Otherwise there can be problems with textures or different scales for the UV coordinates. It's also recommended to not use polygon groups. Otherwise the model can be corrupted."
            }
            )]
          }
          ),Object(T.jsxs)("details", {
            
            className:o,children:[Object(T.jsx)("summary", {
              
              children:"Should have a low-stretch UV map"
            }
            ),Object(T.jsxs)("span", {
              
              className:"explanation",children:[Object(T.jsxs)("span", {
                
                className:"stretch "+o,children:[Object(T.jsxs)("span", {
                  
                  className:"recommended",children:["Recommended: ","< 0.2"]
                }
                ),Object(T.jsxs)("span", {
                  
                  className:"model",children:["Your value:"," ","number"===typeof(null===(t=n.stretch)||void 0===t?void 0:t.singleNumber)?n.stretch.singleNumber.toPrecision(3):"?"]
                }
                )]
              }
              ),"Because Plushify uses the UV map as basis for the sewing pattern, it is important that the UV map represents the unwrapped mesh as closely as possible. If you have a high stretch value, it could mean that you tried to import a model where the UV map was created for texturing. This often leads to poor results. Try lowering the stretch by"," ",Object(T.jsx)("a", {
                
                href:"https://docs.blender.org/manual/en/2.79/editors/uv_image/uv/editing/unwrapping/mapping_types.html#unwrap",target:"_blank",rel:"noopener noreferrer",children:"placing seams and unwrapping the mesh"
              }
              )," ","in your modeling software. Typically, you should not need to manually adjust the UV map after that."]
            }
            ),a&&Object(T.jsx)(O.a, {
              
              basic:!i,toggle:!0,color:"violet",onClick:s,children:"Show areas with high stretch in red"
            }
            )]
          }
          )]
        }
        )]
      }
      )
    }
    var te=n(239);
    n(202);
    function ne(e) {
      
      var t=e.model,n=e.setModel,r=e.reducePattern,a=e.setReducePattern;
      function i(e,r) {
        
        var a=t.nodes.map((function(e) {
          
          return e.map((function(e) {
            
            return e-.5
          }
          ))
        }
        )).map((function(t) {
          
          return"x"===e?r?[t[0],t[2],-t[1]]:[t[0],-t[2],t[1]]:"y"===e?r?[t[2],t[1],-t[0]]:[-t[2],t[1],t[0]]:"z"===e?r?[-t[1],t[0],t[2]]:[t[1],-t[0],t[2]]:t
        }
        )).map((function(e) {
          
          return e.map((function(e) {
            
            return e+.5
          }
          ))
        }
        ));
        n(Object(z.a)(Object(z.a)( {
          
          
        }
        ,t), {
          
          
        }
        , {
          
          nodes:a
        }
        ))
      }
      return Object(T.jsxs)("div", {
        
        className:"ModelControls",children:[Object(T.jsx)("h3", {
          
          children:"Fix Orientation"
        }
        ),Object(T.jsx)("p", {
          
          children:"Plushify works best when the model is facing the right way. Use these buttons to rotate the model so that it aligns with the arrow below it."
        }
        ),Object(T.jsxs)("div", {
          
          className:"orientationButtons",children:[Object(T.jsx)(O.a, {
            
            size:"mini",color:"violet",basic:!0,onClick:function() {
              
              return i("y",!0)
            }
            ,children:"Rotate Left"
          }
          ),Object(T.jsx)(O.a, {
            
            size:"mini",color:"violet",basic:!0,onClick:function() {
              
              return i("y",!1)
            }
            ,children:"Rotate Right"
          }
          ),Object(T.jsx)(O.a, {
            
            size:"mini",color:"violet",basic:!0,onClick:function() {
              
              return i("x",!1)
            }
            ,children:"Flip Forward"
          }
          ),Object(T.jsx)(O.a, {
            
            size:"mini",color:"violet",basic:!0,onClick:function() {
              
              return i("x",!0)
            }
            ,children:"Flip Backward"
          }
          ),Object(T.jsx)(O.a, {
            
            size:"mini",color:"violet",basic:!0,onClick:function() {
              
              return i("z",!1)
            }
            ,children:"Roll Left"
          }
          ),Object(T.jsx)(O.a, {
            
            size:"mini",color:"violet",basic:!0,onClick:function() {
              
              return i("z",!0)
            }
            ,children:"Roll Right"
          }
          )]
        }
        ),Object(T.jsx)("h3", {
          
          children:"Reduce pattern pieces"
        }
        ),Object(T.jsxs)("p", {
          
          children:["The model you uploaded contains ",Object(T.jsx)("b", {
            
            children:t.pattern.length
          }
          )," individual pattern pieces that have to be sewn together."]
        }
        ),Object(T.jsx)("p", {
          
          children:"Often, plushies are symmetrical so that the same piece can be used for the left and right side. By reducing the pattern pieces, Plushify will include pieces which can be used for both the left and right side only once, saving paper when printing the pattern."
        }
        ),Object(T.jsx)(te.a, {
          
          toggle:!0,color:"violet",label:"Reduce pattern pieces",checked:r,onChange:function() {
            
            return a(!r)
          }
          
        }
        )]
      }
      )
    }
    function re(e) {
      
      return e.replace(/[^a-zA-Z\d]/gm,"_")
    }
    function ae(e) {
      
      var t=e.error,n=e.criteria,a=e.model,i=e.setModel,s=e.qualityViewActive,o=e.toggleQualityView,c=e.setShowArrow,l=Object(r.useState)("criteria"),u=Object(A.a)(l,2),h=u[0],f=u[1],j=Object(r.useState)(!0),m=Object(A.a)(j,2),b=m[0],v=m[1],g=Object(r.useState)(!1),x=Object(A.a)(g,2),y=x[0],w=x[1],M=Object(r.useState)(!1),P=Object(A.a)(M,2),I=P[0],S=P[1];
      return t?Object(T.jsx)(K, {
        
        error:t
      }
      ):I?Object(T.jsx)(C.a, {
        
        to: {
          
          pathname:I
        }
        
      }
      ):"criteria"===h?Object(T.jsxs)(T.Fragment, {
        
        children:[Object(T.jsx)(ee, {
          
          criteria:n,hasModel:!!a,qualityViewActive:s,toggleQualityView:o
        }
        ),a&&Object(T.jsx)(O.a, {
          
          className:"nextBtn",color:"violet",onClick:function() {
            
            f("orientation"),c(!0),s&&o()
          }
          ,children:"Proceed"
        }
        )]
      }
      ):"orientation"===h?Object(T.jsxs)(T.Fragment, {
        
        children:[Object(T.jsx)(ne, {
          
          model:a,setModel:i,reducePattern:b,setReducePattern:v
        }
        ),Object(T.jsxs)("div", {
          
          className:"orientationNavigation",children:[Object(T.jsx)(O.a, {
            
            color:"violet",basic:!0,disabled:y,onClick:function() {
              
              f("criteria"),c(!1)
            }
            ,children:"Go Back"
          }
          ),Object(T.jsx)(O.a, {
            
            loading:y,className:"createBtn",color:"violet",onClick:function() {
              
              w(!0),setTimeout(Object(p.a)(d.a.mark((function e() {
                
                var t,n;
                return d.a.wrap((function(e) {
                  
                  for(;
                  ;
                  ) switch(e.prev=e.next) {
                    
                    case 0:return t=b?Q()(a,le(a)):a,e.next=3,Object(k.d)(t);
                    case 3:n=e.sent,S("/plushie/".concat(n,"--").concat(re(t.name),"/overview"));
                    case 5:case"end":return e.stop()
                  }
                  
                }
                ),e)
              }
              ))),50)
            }
            ,children:"Create Plushie"
          }
          )]
        }
        )]
      }
      ):void 0
    }
    function ie(e,t) {
      
      return Math.sqrt(Math.pow(t[0]-e[0],2)+Math.pow(t[1]-e[1],2))
    }
    function se(e,t) {
      
      for(var n=e.faces.map((function(e) {
        
        return t.faces[e]
      }
      )).filter((function(e) {
        
        return 0!==e.seamInfo
      }
      )),r=[0,0,0],a=0,i=0;
      i<n.length;
      i++) {
        
        var s=n[i];
        switch(s.seamInfo) {
          
          case 1:r[0]++,a+=ie(t.patternCoordinates[s.patternCoordinateIdx[0]],t.patternCoordinates[s.patternCoordinateIdx[1]]);
          break;
          case 2:r[0]++,a+=ie(t.patternCoordinates[s.patternCoordinateIdx[1]],t.patternCoordinates[s.patternCoordinateIdx[2]]);
          break;
          case 3:r[1]++,a+=ie(t.patternCoordinates[s.patternCoordinateIdx[0]],t.patternCoordinates[s.patternCoordinateIdx[1]])+ie(t.patternCoordinates[s.patternCoordinateIdx[1]],t.patternCoordinates[s.patternCoordinateIdx[2]]);
          break;
          case 4:r[0]++,a+=ie(t.patternCoordinates[s.patternCoordinateIdx[2]],t.patternCoordinates[s.patternCoordinateIdx[0]]);
          break;
          case 5:r[1]++,a+=ie(t.patternCoordinates[s.patternCoordinateIdx[2]],t.patternCoordinates[s.patternCoordinateIdx[0]])+ie(t.patternCoordinates[s.patternCoordinateIdx[0]],t.patternCoordinates[s.patternCoordinateIdx[1]]);
          break;
          case 6:r[1]++,a+=ie(t.patternCoordinates[s.patternCoordinateIdx[2]],t.patternCoordinates[s.patternCoordinateIdx[0]])+ie(t.patternCoordinates[s.patternCoordinateIdx[1]],t.patternCoordinates[s.patternCoordinateIdx[2]]);
          break;
          case 7:r[2]++,a+=ie(t.patternCoordinates[s.patternCoordinateIdx[2]],t.patternCoordinates[s.patternCoordinateIdx[0]])+ie(t.patternCoordinates[s.patternCoordinateIdx[1]],t.patternCoordinates[s.patternCoordinateIdx[2]])+ie(t.patternCoordinates[s.patternCoordinateIdx[0]],t.patternCoordinates[s.patternCoordinateIdx[1]])
        }
        
      }
      return {
        
        faceEdgeCount:r,edgeLength:a
      }
      
    }
    function oe(e,t) {
      
      var n=e.faces.map((function(e) {
        
        return t.faces[e]
      }
      )),r= {
        
        
      }
      ;
      n.forEach((function(e) {
        
        for(var n=0;
        n<3;
        n++) r[e.patternCoordinateIdx[n]]= {
          
          coordinateIdx:e.patternCoordinateIdx[n],position:t.patternCoordinates[e.patternCoordinateIdx[n]]
        }
        
      }
      )),r=Object.values(r);
      var a=0,i=0;
      return r.forEach((function(e) {
        
        var t=e.position;
        a+=t[0],i+=t[1]
      }
      )),a/=r.length,i/=r.length,r.sort((function(e,t) {
        
        return ie(t.position,[a,i])-ie(e.position,[a,i])
      }
      )),r
    }
    function ce(e,t) {
      
      for(var n= {
        
        
      }
      ,r=0;
      r<t.length;
      r++) n[t[r].coordinateIdx]=e[r].coordinateIdx;
      return n
    }
    function le(e) {
      
      var t= {
        
        pattern: {
          
          
        }
        ,faces: {
          
          
        }
        
      }
      ;
      return e.pattern.forEach((function(n,r) {
        
        if("number"!==typeof n.linkedWith&&!t.pattern[r]) {
          
          var a=e.pattern.filter((function(e) {
            
            return e!==n&&"number"!==typeof e.linkedWith&&e.faces.length===n.faces.length
          }
          ));
          if(a.length) for(var i=se(n,e),s=oe(n,e),o=0;
          o<a.length;
          o++) {
            
            var c=a[o],l=se(c,e);
            if(i.faceEdgeCount[0]===l.faceEdgeCount[0]&&i.faceEdgeCount[1]===l.faceEdgeCount[1]&&i.faceEdgeCount[2]===l.faceEdgeCount[2]&&Math.abs(i.edgeLength-l.edgeLength)<.001) if("continue"===function() {
              
              var n=oe(c,e);
              if(s.length!==n.length) return"continue";
              var a=ce(s,n);
              c.faces.forEach((function(n) {
                
                var r=e.faces[n].patternCoordinateIdx;
                t.faces[n]= {
                  
                  patternCoordinateIdx: {
                    
                    $set:[a[r[0]],a[r[1]],a[r[2]]]
                  }
                  
                }
                
              }
              ));
              var i=e.pattern.indexOf(c);
              t.pattern[i]= {
                
                linkedWith: {
                  
                  $set:r
                }
                
              }
              
            }
            ()) continue
          }
          
        }
        
      }
      )),t
    }
    n(204);
    var ue=function() {
      
      var e=!1,t= {
        
        
      }
      ,n=function() {
        
        var n=t,r=n.averageArea,a=n.modelAreaList,i=n.uvAreaList,s=a.map((function(e,t) {
          
          return Math.abs(a[t]/ i[t]-r)/ r
        }
        ));
        return function(t,n) {
          
          var r;
          r=e?s.map((function(e) {
            
            return[1,1-e,1-e,1,1-e,1-e,1,1-e,1-e]
          }
          )):s.map((function() {
            
            return[.6,.6,.6,.6,.6,.6,.6,.6,.6]
          }
          )),n.geometry.setAttribute("color",new E.f(r.flat(),3))
        }
        
      }
      ;
      return n.update=function(n) {
        
        e=n.active,t=n.stretch
      }
      ,n
    }
    (),he= {
      
      obj:"unknown",map:"unknown",tris:"unknown",single:"unknown",stretch:"unknown"
    }
    ;
    function de(e) {
      
      var t=e.children,n=Object(r.useState)(he),a=Object(A.a)(n,2),i=a[0],s=a[1],o=Object(r.useState)(),c=Object(A.a)(o,2),l=c[0],u=c[1],h=Object(r.useState)(!1),d=Object(A.a)(h,2),p=d[0],f=d[1],j=Object(r.useState)(!1),m=Object(A.a)(j,2),b=m[0],v=m[1],g=Object(r.useState)(!1),x=Object(A.a)(g,2),O=x[0],y=x[1],w=Object(r.useState)(!1),C=Object(A.a)(w,2),k=C[0],M=C[1];
      return ue.update( {
        
        active:p,stretch:i.stretch
      }
      ),Object(T.jsxs)(N.a, {
        
        size:"large",trigger:t,className:"NewPlushieModal",closeIcon:!0,onOpen:function() {
          
          u(),s(he),f(!1),v(!1),y(!1),M(!1)
        }
        ,children:[Object(T.jsx)(N.a.Header, {
          
          children:"Create a new Plushie"
        }
        ),Object(T.jsx)(N.a.Content, {
          
          children:Object(T.jsxs)("div", {
            
            className:"content",children:[Object(T.jsx)("div", {
              
              className:"criteria",children:Object(T.jsx)(ae, {
                
                error:b,criteria:i,model:l,setModel:u,qualityViewActive:p,toggleQualityView:function() {
                  
                  return f(!p)
                }
                ,setShowArrow:M
              }
              )
            }
            ),Object(T.jsx)("div", {
              
              className:"renderer",children:Object(T.jsx)(J, {
                
                error:b,model:l,isLoading:O,modelColors:ue,showArrow:k,handleFile:function(e) {
                  
                  y(!0),setTimeout((function() {
                    
                    var t=new FileReader;
                    t.addEventListener("load",(function() {
                      
                      try {
                        
                        var n=t.result,r=Object(z.a)( {
                          
                          
                        }
                        ,he),a=n.split("\n").map((function(e) {
                          
                          return e.trim().split(" ").filter((function(e) {
                            
                            return!!e
                          }
                          ))
                        }
                        ));
                        if(r.obj=function(e) {
                          
                          for(var t=!1,n=!1,r=0;
                          r<e.length;
                          r++) {
                            
                            var a=e[r];
                            if("v"===a[0]&&a.length>=4&&(t=!0),"f"===a[0]&&a.length>=4&&(n=!0),t&&n) return!0
                          }
                          return!1
                        }
                        (a),!r.obj) return y(!1),s(r);
                        if(r.map=function(e) {
                          
                          for(var t=0;
                          t<e.length;
                          t++) {
                            
                            var n=Object(I.a)(e[t]),r=n[0],a=n.slice(1);
                            if("f"===r&&!a.every((function(e) {
                              
                              var t=e.split("/");
                              return t[0]&&t[1]
                            }
                            ))) return!1
                          }
                          return!0
                        }
                        (a),r.tris=function(e) {
                          
                          for(var t=0;
                          t<e.length;
                          t++) {
                            
                            var n=Object(I.a)(e[t]),r=n[0],a=n.slice(1);
                            if("f"===r&&a.length>4) return!1
                          }
                          return!0
                        }
                        (a),r.single=function(e) {
                          
                          for(var t=!1,n=!1,r=0;
                          r<e.length;
                          r++) {
                            
                            var a=Object(A.a)(e[r],1)[0];
                            if("o"===a) {
                              
                              if(t) return!1;
                              t=!0
                            }
                            if("g"===a) {
                              
                              if(n) return!1;
                              n=!0
                            }
                            
                          }
                          return!0
                        }
                        (a)||"warning",!r.map||!r.tris) return y(!1),s(r);
                        var i=function(e) {
                          
                          var t=[],n=[],r=[];
                          e.forEach((function(e) {
                            
                            var a=e;
                            if("v"===a[0]) t.push(pe(a));
                            else if("vt"===a[0]) r.push([parseFloat(a[1]),parseFloat(a[2])]);
                            else if("f"===a[0]) if(5===a.length) {
                              
                              var i=a.slice();
                              i.splice(3,1);
                              var s=a.slice();
                              s.splice(1,1),n.push( {
                                
                                nodes:pe(i,(function(e) {
                                  
                                  return e-1
                                }
                                ),0),patternCoordinateIdx:pe(i,(function(e) {
                                  
                                  return e-1
                                }
                                ),1),seamInfo:0
                              }
                              ),n.push( {
                                
                                nodes:pe(s,(function(e) {
                                  
                                  return e-1
                                }
                                ),0),patternCoordinateIdx:pe(s,(function(e) {
                                  
                                  return e-1
                                }
                                ),1),seamInfo:0
                              }
                              )
                            }
                            else n.push( {
                              
                              nodes:pe(a,(function(e) {
                                
                                return e-1
                              }
                              ),0),patternCoordinateIdx:pe(a,(function(e) {
                                
                                return e-1
                              }
                              ),1),seamInfo:0
                            }
                            )
                          }
                          )),n.forEach((function(e) {
                            
                            e.nodes.forEach((function(n,r) {
                              
                              n<0&&(e.nodes[r]=t.length+n+1)
                            }
                            )),e.patternCoordinateIdx.forEach((function(t,n) {
                              
                              t<0&&(e.patternCoordinateIdx[n]=r.length+t+1)
                            }
                            ))
                          }
                          ));
                          var a=function(e) {
                            
                            var t,n,r=[],a=new Set(e),i=new Set,s=[];
                            e.forEach((function(e,t) {
                              
                              s[e.patternCoordinateIdx[0]]=s[e.patternCoordinateIdx[0]]||[],s[e.patternCoordinateIdx[1]]=s[e.patternCoordinateIdx[1]]||[],s[e.patternCoordinateIdx[2]]=s[e.patternCoordinateIdx[2]]||[],s[e.patternCoordinateIdx[0]].push(e),s[e.patternCoordinateIdx[1]].push(e),s[e.patternCoordinateIdx[2]].push(e),e.idx=t
                            }
                            ));
                            for(;
                            a.size>0;
                            ) {
                              
                              for(t= {
                                
                                faces:new Set
                              }
                              ,r.push(t),n=Object(A.a)(a,1)[0],t.faces.add(n),a.delete(n),fe(i,n,s,t.faces);
                              i.size>0;
                              ) {
                                
                                n=Object(A.a)(i,1)[0],t.faces.add(n),a.delete(n),i.delete(n),fe(i,n,s,t.faces)
                              }
                              t.faces=Array.from(t.faces).map((function(e) {
                                
                                var t=e.idx;
                                return delete e.idx,t
                              }
                              ))
                            }
                            return function(e,t) {
                              
                              var n=[];
                              t.forEach((function(e) {
                                
                                e.faces.forEach((function(t) {
                                  
                                  return n[t]=e
                                }
                                ))
                              }
                              ));
                              var r=[];
                              e.forEach((function(e) {
                                
                                var t=e.patternCoordinateIdx[0],n=e.patternCoordinateIdx[1],a=e.patternCoordinateIdx[2];
                                r[t]=r[t]||[],r[n]=r[n]||[],r[a]=r[a]||[],r[t][n]=r[t][n]||[],r[n][a]=r[n][a]||[],r[a][t]=r[a][t]||[],r[t][n].push(e),r[n][a].push(e),r[a][t].push(e),r[n][t]=r[n][t]||[],r[a][n]=r[a][n]||[],r[t][a]=r[t][a]||[],r[n][t].push(e),r[a][n].push(e),r[t][a].push(e)
                              }
                              )),e.forEach((function(e) {
                                
                                var t=r[e.patternCoordinateIdx[0]][e.patternCoordinateIdx[1]],n=r[e.patternCoordinateIdx[1]][e.patternCoordinateIdx[2]],a=r[e.patternCoordinateIdx[2]][e.patternCoordinateIdx[0]],i=1===t.length,s=1===n.length,o=1===a.length;
                                e.seamInfo=1*i+2*s+4*o
                              }
                              ))
                            }
                            (e,r),r
                          }
                          (n);
                          return {
                            
                            nodes:je(t),faces:n,pattern:a,patternCoordinates:r,marking:[],name:"new Plushie",color:["#999999"],size:50,settings: {
                              
                              seamAllowance:6
                            }
                            
                          }
                          
                        }
                        (a);
                        i.name=e.name.substr(0,e.name.length-4),r.stretch=function(e) {
                          
                          for(var t=function(e) {
                            
                            return e.faces.reduce((function(t,n) {
                              
                              var r=n.nodes.map((function(t) {
                                
                                return e.nodes[t]
                              }
                              )),a=r[1][0]-r[0][0],i=r[1][1]-r[0][1],s=r[1][2]-r[0][2],o=r[2][0]-r[0][0],c=r[2][1]-r[0][1],l=r[2][2]-r[0][2],u=.5*Math.sqrt(Math.pow(i*l-s*c,2)+Math.pow(s*o-a*l,2)+Math.pow(a*c-i*o,2));
                              t.modelArea+=u,t.modelAreaList.push(u);
                              var h=n.patternCoordinateIdx.map((function(t) {
                                
                                return e.patternCoordinates[t]
                              }
                              )),d=Math.abs(.5*(h[0][0]*(h[1][1]-h[2][1])+h[1][0]*(h[2][1]-h[0][1])+h[2][0]*(h[0][1]-h[1][1])));
                              return t.uvArea+=d,t.uvAreaList.push(d),t.faceDistortion.push(u/ d),t
                            }
                            ), {
                              
                              modelArea:0,uvArea:0,modelAreaList:[],uvAreaList:[],faceDistortion:[]
                            }
                            )
                          }
                          (e),n=t.modelArea,r=t.uvArea,a=t.faceDistortion,i=t.modelAreaList,s=t.uvAreaList,o=n/ r,c=0,l=0;
                          l<a.length;
                          l++) a[l]!==1/ 0&&(c+=Math.pow(a[l]-o,2)/ a.length);
                          return {
                            
                            singleNumber:Math.sqrt(c)/ o,averageArea:o,modelAreaList:i,uvAreaList:s
                          }
                          
                        }
                        (i),s(r),u(i),y(!1)
                      }
                      catch(o) {
                        
                        v(JSON.stringify( {
                          
                          os:navigator.platform,ua:navigator.userAgent,error:o.toString()
                        }
                        ,void 0,2)),y(!1)
                      }
                      
                    }
                    )),t.readAsText(e)
                  }
                  ),50)
                }
                
              }
              )
            }
            )]
          }
          )
        }
        )]
      }
      )
    }
    function pe(e) {
      
      var t=arguments.length>1&&void 0!==arguments[1]?arguments[1]:function(e) {
        
        return e
      }
      ,n=arguments.length>2&&void 0!==arguments[2]?arguments[2]:0;
      return[t(parseFloat(e[1].split("/")[n])),t(parseFloat(e[2].split("/")[n])),t(parseFloat(e[3].split("/")[n]))]
    }
    function fe(e,t,n,r) {
      
      var a=[];
      a.push.apply(a,Object(S.a)(n[t.patternCoordinateIdx[0]])),a.push.apply(a,Object(S.a)(n[t.patternCoordinateIdx[1]])),a.push.apply(a,Object(S.a)(n[t.patternCoordinateIdx[2]])),a.forEach((function(t) {
        
        e.has(t)||r.has(t)||e.add(t)
      }
      ))
    }
    function je(e) {
      
      var t= {
        
        x:[1/ 0,-1/ 0],y:[1/ 0,-1/ 0],z:[1/ 0,-1/ 0]
      }
      ;
      e.forEach((function(e) {
        
        var n=Object(A.a)(e,3),r=n[0],a=n[1],i=n[2];
        r<t.x[0]&&(t.x[0]=r),r>t.x[1]&&(t.x[1]=r),a<t.y[0]&&(t.y[0]=a),a>t.y[1]&&(t.y[1]=a),i<t.z[0]&&(t.z[0]=i),i>t.z[1]&&(t.z[1]=i)
      }
      ));
      var n=1/ Math.max(t.x[1]-t.x[0],t.y[1]-t.y[0],t.z[1]-t.z[0]),r=(1-(t.x[1]-t.x[0])*n)/ 2,a=(1-(t.y[1]-t.y[0])*n)/ 2,i=(1-(t.z[1]-t.z[0])*n)/ 2;
      return e.map((function(e) {
        
        return[(e[0]-t.x[0])*n+r,(e[1]-t.y[0])*n+a,(e[2]-t.z[0])*n+i].map((function(e) {
          
          return parseFloat(e.toPrecision(6))
        }
        ))
      }
      ))
    }
    var me=n.p+"static/media/pattern.f4d6a90e.png",be=n.p+"static/media/marking.1a67ab13.png",ve=n.p+"static/media/size.ae911d97.png";
    function ge(e) {
      
      e.loadPlushie;
      return Object(T.jsx)(v.a, {
        
        vertical:!0,children:Object(T.jsxs)(g.a, {
          
          children:[Object(T.jsx)(w.a, {
            
            as:"h2",children:"How it works"
          }
          ),Object(T.jsxs)(M.a, {
            
            divided:!0,columns:3,verticalAlign:"middle",className:"how-it-works",children:[Object(T.jsxs)(M.a.Row, {
              
              children:[Object(T.jsx)(M.a.Column, {
                
                textAlign:"center",children:Object(T.jsx)("img", {
                  
                  src:"guide/img/pattern.svg",alt:""
                }
                )
              }
              ),Object(T.jsx)(M.a.Column, {
                
                textAlign:"center",children:Object(T.jsx)("img", {
                  
                  src:"guide/img/import.svg",alt:""
                }
                )
              }
              ),Object(T.jsx)(M.a.Column, {
                
                textAlign:"center",children:Object(T.jsx)("img", {
                  
                  src:"guide/img/print.svg",alt:""
                }
                )
              }
              )]
            }
            ),Object(T.jsxs)(M.a.Row, {
              
              children:[Object(T.jsxs)(M.a.Column, {
                
                children:[Object(T.jsx)(w.a, {
                  
                  as:"h3",textAlign:"center",children:"Create 3D Model"
                }
                ),Object(T.jsx)("p", {
                  
                  children:"Use an existing 3D model or create one yourself with 3D modeling software such as Blender or Maya. Plushify will use this model to derive the pattern for the plushie."
                }
                )]
              }
              ),Object(T.jsxs)(M.a.Column, {
                
                children:[Object(T.jsx)(w.a, {
                  
                  as:"h3",textAlign:"center",children:"Upload Your Model"
                }
                ),Object(T.jsx)("p", {
                  
                  children:"Upload the model to Plushify and specify the details like colors, markings, fur-direction, or the size of the plushie. Visualize different designs before you start sewing!"
                }
                )]
              }
              ),Object(T.jsxs)(M.a.Column, {
                
                children:[Object(T.jsx)(w.a, {
                  
                  as:"h3",textAlign:"center",children:"Use the Pattern to Build Your Plushie"
                }
                ),Object(T.jsx)("p", {
                  
                  children:"Using your settings, Plushify creates the pattern of your plushie as PDF. After that the only thing left to do is to cut out the pieces and sew them together."
                }
                )]
              }
              )]
            }
            )]
          }
          ),Object(T.jsx)(M.a, {
            
            verticalAlign:"middle",className:"stripe",children:Object(T.jsxs)(M.a.Row, {
              
              children:[Object(T.jsxs)(M.a.Column, {
                
                width:"9",children:[Object(T.jsx)(w.a, {
                  
                  as:"h3",children:"Pattern"
                }
                ),Object(T.jsx)("p", {
                  
                  children:"Select a body part in the 3D view and see the pattern piece. Plushify allows you to set a name and other properties of each piece so that you can easily find it again in the printout."
                }
                )]
              }
              ),Object(T.jsx)(M.a.Column, {
                
                width:"7",children:Object(T.jsx)(P.a, {
                  
                  shape:"rounded",bordered:!0,centered:!0,src:me
                }
                )
              }
              ),Object(T.jsx)(M.a.Column, {
                
                width:"7",children:Object(T.jsx)(P.a, {
                  
                  shape:"rounded",bordered:!0,centered:!0,src:be
                }
                )
              }
              ),Object(T.jsxs)(M.a.Column, {
                
                width:"9",children:[Object(T.jsx)(w.a, {
                  
                  as:"h3",children:"Markings"
                }
                ),Object(T.jsx)("p", {
                  
                  children:"Details that are not part of the sewing pattern can be added as markings. With Plushify you can use your own images and dynamically place them on the 3D model."
                }
                )]
              }
              ),Object(T.jsxs)(M.a.Column, {
                
                width:"9",children:[Object(T.jsx)(w.a, {
                  
                  as:"h3",children:"Size"
                }
                ),Object(T.jsx)("p", {
                  
                  children:"From the smallest to the very biggest. Plushify allows you to create patterns for plushies of any size. The 3D preview shows you how big the plushie would be in relation to a human and when printing the pattern it is automatically scaled according to your preferences."
                }
                )]
              }
              ),Object(T.jsx)(M.a.Column, {
                
                width:"7",children:Object(T.jsx)(P.a, {
                  
                  shape:"rounded",bordered:!0,centered:!0,src:ve
                }
                )
              }
              )]
            }
            )
          }
          ),Object(T.jsxs)(v.a, {
            
            basic:!0,textAlign:"center",style: {
              
              marginTop:"3em",marginBottom:"3em"
            }
            ,children:[Object(T.jsx)(w.a, {
              
              as:"h2",children:"Get Started Now"
            }
            ),Object(T.jsx)(de, {
              
              children:Object(T.jsxs)(O.a, {
                
                size:"huge",color:"violet",children:[Object(T.jsx)(y.a, {
                  
                  name:"plus"
                }
                ),"Create new plushie"]
              }
              )
            }
            ),Object(T.jsx)("span", {
              
              className:"or-connector",children:"or"
            }
            ),Object(T.jsxs)(O.a, {
              
              size:"huge",basic:!0,color:"violet",link:!0,href:"guide",children:[Object(T.jsx)(y.a, {
                
                name:"help circle"
              }
              ),"Check out the Userguide"]
            }
            )]
          }
          )]
        }
        )
      }
      )
    }
    var xe=n(249);
    function Oe(e) {
      
      var t=e.data,n=e.onRemove;
      function r() {
        
        return(r=Object(p.a)(d.a.mark((function e(t) {
          
          return d.a.wrap((function(e) {
            
            for(;
            ;
            ) switch(e.prev=e.next) {
              
              case 0:return e.next=2,Object(k.c)(t);
              case 2:n(t);
              case 3:case"end":return e.stop()
            }
            
          }
          ),e)
        }
        )))).apply(this,arguments)
      }
      return Object(T.jsxs)(g.a, {
        
        className:"PlushieList",children:[Object(T.jsx)(w.a, {
          
          as:"h2",children:"Recent Plushies"
        }
        ),Object(T.jsx)(xe.a.Group, {
          
          children:t.map((function(e) {
            
            var t=e.value,n=e.key;
            return Object(T.jsxs)(xe.a, {
              
              className:"plushie-card",href:"#/plushie/".concat(n,"--").concat(re(t.name),"/overview"),children:[Object(T.jsxs)(xe.a.Content, {
                
                className:"preview",children:[t.image?Object(T.jsx)("img", {
                  
                  src:t.image,alt:""
                }
                ):Object(T.jsxs)(U, {
                  
                  view:"side",children:[Object(T.jsx)(L, {
                    
                    
                  }
                  ),Object(T.jsx)(D, {
                    
                    position:[-1,1,0]
                  }
                  ),Object(T.jsx)(F, {
                    
                    plushie:t,modules:[V,q,function() {
                      
                      return function(e,t) {
                        
                        t.rotation.y=-.5
                      }
                      
                    }
                    ]
                  }
                  )]
                }
                ),Object(T.jsx)(O.a, {
                  
                  icon:!0,className:"delete-button",onClick:function(e) {
                    
                    e.stopPropagation(),e.preventDefault(),function(e) {
                      
                      r.apply(this,arguments)
                    }
                    (n)
                  }
                  ,children:Object(T.jsx)(y.a, {
                    
                    name:"trash alternate outline"
                  }
                  )
                }
                )]
              }
              ),Object(T.jsx)(xe.a.Content, {
                
                children:Object(T.jsx)(xe.a.Header, {
                  
                  children:t.name
                }
                )
              }
              )]
            }
            ,n)
          }
          ))
        }
        )]
      }
      )
    }
    n(205);
    var ye=function(e) {
      
      Object(l.a)(n,e);
      var t=Object(u.a)(n);
      function n(e) {
        
        var r;
        return Object(o.a)(this,n),(r=t.call(this,e)).contentContainer=a.a.createRef(),r.loadPlushie=function() {
          
          var e=document.createElement("input");
          e.setAttribute("type","file"),e.setAttribute("accept",".plush"),e.addEventListener("change",(function() {
            
            var t=e.files[0],n=new FileReader;
            n.addEventListener("load",Object(p.a)(d.a.mark((function e() {
              
              var t,a;
              return d.a.wrap((function(e) {
                
                for(;
                ;
                ) switch(e.prev=e.next) {
                  
                  case 0:return t=JSON.parse(n.result),e.next=3,Object(k.d)(t);
                  case 3:a=e.sent,r.setState( {
                    
                    forceRedirect: {
                      
                      pathname:"/plushie/".concat(a,"--").concat(re(t.name),"/overview")
                    }
                    
                  }
                  );
                  case 5:case"end":return e.stop()
                }
                
              }
              ),e)
            }
            )))),n.readAsText(t)
          }
          )),e.click()
        }
        ,r.scrollDown=function() {
          
          r.contentContainer.current.scrollIntoView( {
            
            block:"start",inline:"nearest",behavior:"smooth"
          }
          )
        }
        ,r.state= {
          
          forceRedirect:!1,isLoading:!0,data:[]
        }
        ,r
      }
      return Object(c.a)(n,[ {
        
        key:"componentDidMount",value:function() {
          
          var e=Object(p.a)(d.a.mark((function e() {
            
            return d.a.wrap((function(e) {
              
              for(;
              ;
              ) switch(e.prev=e.next) {
                
                case 0:return e.t0=this,e.next=3,Object(k.b)();
                case 3:e.t1=e.sent,e.t2= {
                  
                  data:e.t1,isLoading:!1
                }
                ,e.t0.setState.call(e.t0,e.t2);
                case 6:case"end":return e.stop()
              }
              
            }
            ),e,this)
          }
          )));
          return function() {
            
            return e.apply(this,arguments)
          }
          
        }
        ()
      }
      , {
        
        key:"render",value:function() {
          
          var e=this,t=this.state,n=t.forceRedirect,r=t.data,a=t.isLoading,i=r.length>0;
          return n?Object(T.jsx)(C.a, {
            
            to:n
          }
          ):a?Object(T.jsx)(m.a, {
            
            active:!0,inverted:!0,children:Object(T.jsx)(b.a, {
              
              size:"large"
            }
            )
          }
          ):Object(T.jsxs)("div", {
            
            className:j()("LoginDisplay","pusher", {
              
              returning:i
            }
            ),children:[Object(T.jsx)("div", {
              
              className:"masthead"
            }
            ),Object(T.jsxs)(v.a, {
              
              inverted:!0,vertical:!0,textAlign:"center",className:"masthead",children:[Object(T.jsx)(g.a, {
                
                children:Object(T.jsx)(x.a, {
                  
                  size:"large",secondary:!0,children:Object(T.jsxs)(x.a.Item, {
                    
                    position:"right",children:[Object(T.jsx)(de, {
                      
                      children:Object(T.jsxs)(O.a, {
                        
                        inverted:!0,basic:!0,children:[Object(T.jsx)(y.a, {
                          
                          name:"plus"
                        }
                        ),"New"]
                      }
                      )
                    }
                    ),Object(T.jsxs)(O.a, {
                      
                      inverted:!0,basic:!0,onClick:this.loadPlushie,children:[Object(T.jsx)(y.a, {
                        
                        name:"file"
                      }
                      ),"Load"]
                    }
                    )]
                  }
                  )
                }
                )
              }
              ),Object(T.jsxs)(g.a, {
                
                text:!0,style: {
                  
                  position:"absolute",left:"0",right:"0"
                }
                ,children:[Object(T.jsx)(w.a, {
                  
                  as:"h1",inverted:!0,children:"Plushify"
                }
                ),i?Object(T.jsx)("h2", {
                  
                  children:"Welcome Back!"
                }
                ):Object(T.jsx)("h2", {
                  
                  children:"Your tool to create plushie and stuffed animal patterns"
                }
                )]
              }
              )]
            }
            ),Object(T.jsx)("div", {
              
              ref:this.contentContainer,children:i?Object(T.jsx)(Oe, {
                
                data:r,onRemove:function(t) {
                  
                  return e.setState( {
                    
                    data:r.filter((function(e) {
                      
                      return e.key!==t
                    }
                    ))
                  }
                  )
                }
                
              }
              ):Object(T.jsx)(ge, {
                
                loadPlushie:this.loadPlushie
              }
              )
            }
            ),Object(T.jsx)(v.a, {
              
              className:"footer",children:Object(T.jsxs)(g.a, {
                
                children:["Copyright \xa9 2022 Sebastian Stamm | All rights reserved.",Object(T.jsxs)("span", {
                  
                  style: {
                    
                    float:"right"
                  }
                  ,children:["Contact: ",Object(T.jsx)("a", {
                    
                    href:"mailto:mail@plushify.net",children:"mail@plushify.net"
                  }
                  )]
                }
                )]
              }
              )
            }
            )]
          }
          )
        }
        
      }
      ]),n
    }
    (r.Component),we=function(e) {
      
      Object(l.a)(n,e);
      var t=Object(u.a)(n);
      function n() {
        
        return Object(o.a)(this,n),t.apply(this,arguments)
      }
      return Object(c.a)(n,[ {
        
        key:"render",value:function() {
          
          return Object(T.jsx)(ye, {
            
            
          }
          )
        }
        
      }
      ]),n
    }
    (r.Component),Ce=(n(206),n(207),n(104)),ke=n(251),Me=n(136),Pe=n.n(Me),Ie=n(91),Se=n.n(Ie),ze=n(257);
    function Ae(e) {
      
      var t,n=e.name,r=e.save,a=e.view;
      return t=Object(T.jsx)(ze.a, {
        
        children:Object(T.jsx)(ze.a.Section, {
          
          active:!0,children:n
        }
        )
      }
      ),Object(T.jsxs)(x.a, {
        
        attached:!0,className:"pl-dashboard-navbar",children:[Object(T.jsxs)(x.a.Item, {
          
          className:"logo",fitted:"vertically",href:"/",children:[Object(T.jsx)(y.a, {
            
            name:"leaf",size:"large"
          }
          )," Plushify"]
        }
        ),Object(T.jsx)(x.a.Item, {
          
          children:t
        }
        ),Object(T.jsxs)(x.a.Menu, {
          
          position:"right",children:[a&&Object(T.jsx)(x.a.Item, {
            
            icon:"help circle",name:"Help",href:"/guide/".concat(Ne(a),".html"),target:"_blank"
          }
          ),r&&Object(T.jsx)(x.a.Item, {
            
            icon:"save",name:"Save",onClick:r,color:"purple"
          }
          )]
        }
        )]
      }
      )
    }
    function Ne(e) {
      
      switch(e) {
        
        case"overview":return"import";
        default:return e
      }
      
    }
    var Ee=function(e) {
      
      Object(l.a)(n,e);
      var t=Object(u.a)(n);
      function n() {
        
        var e;
        Object(o.a)(this,n);
        for(var r=arguments.length,a=new Array(r),i=0;
        i<r;
        i++) a[i]=arguments[i];
        return(e=t.call.apply(t,[this].concat(a))).handleItemClick=function(t,n) {
          
          var r=n.name;
          e.props.plushie.nodes.length&&e.props.changeView(r)
        }
        ,e
      }
      return Object(c.a)(n,[ {
        
        key:"render",value:function() {
          
          var e=this.props.view;
          return Object(T.jsxs)(x.a, {
            
            className:"plushie-menu",icon:"labeled",vertical:!0,pointing:!0,attached:!0,color:"violet",children:[Object(T.jsxs)(x.a.Item, {
              
              name:"overview",active:"overview"===e,onClick:this.handleItemClick,children:[Object(T.jsx)(y.a, {
                
                name:"leaf"
              }
              ),"Overview"]
            }
            ),Object(T.jsxs)(x.a.Item, {
              
              name:"pattern",active:"pattern"===e,onClick:this.handleItemClick,children:[Object(T.jsx)(y.a, {
                
                name:"puzzle"
              }
              ),"Pattern"]
            }
            ),Object(T.jsxs)(x.a.Item, {
              
              name:"colors",active:"colors"===e,onClick:this.handleItemClick,children:[Object(T.jsx)(y.a, {
                
                name:"paint brush"
              }
              ),"Colors"]
            }
            ),Object(T.jsxs)(x.a.Item, {
              
              name:"markings",active:"markings"===e,onClick:this.handleItemClick,children:[Object(T.jsx)(y.a, {
                
                name:"paw"
              }
              ),"Markings"]
            }
            ),Object(T.jsxs)(x.a.Item, {
              
              name:"size",active:"size"===e,onClick:this.handleItemClick,children:[Object(T.jsx)(y.a, {
                
                name:"expand"
              }
              ),"Size"]
            }
            ),Object(T.jsxs)(x.a.Item, {
              
              name:"print",active:"print"===e,onClick:this.handleItemClick,children:[Object(T.jsx)(y.a, {
                
                name:"print"
              }
              ),"Print"]
            }
            )]
          }
          )
        }
        
      }
      ]),n
    }
    (r.Component),Le=n(241),De=n(252);
    function Fe(e) {
      
      return e.toLocaleString()
    }
    var Re=function(e) {
      
      Object(l.a)(n,e);
      var t=Object(u.a)(n);
      function n() {
        
        var e;
        Object(o.a)(this,n);
        for(var r=arguments.length,a=new Array(r),i=0;
        i<r;
        i++) a[i]=arguments[i];
        return(e=t.call.apply(t,[this].concat(a))).updateName=function(t) {
          
          var n=t.target.value;
          e.props.updatePlushie( {
            
            name: {
              
              $set:n
            }
            
          }
          )
        }
        ,e
      }
      return Object(c.a)(n,[ {
        
        key:"render",value:function() {
          
          var e=this.props.plushie,t= {
            
            x:[1/ 0,-1/ 0],y:[1/ 0,-1/ 0],z:[1/ 0,-1/ 0]
          }
          ;
          e.nodes.forEach((function(e) {
            
            var n=Object(A.a)(e,3),r=n[0],a=n[1],i=n[2];
            r<t.x[0]&&(t.x[0]=r),r>t.x[1]&&(t.x[1]=r),a<t.y[0]&&(t.y[0]=a),a>t.y[1]&&(t.y[1]=a),i<t.z[0]&&(t.z[0]=i),i>t.z[1]&&(t.z[1]=i)
          }
          ));
          var n=[t.x[1]-t.x[0],t.y[1]-t.y[0],t.z[1]-t.z[0]],r=Math.round(e.size),a=Math.round(e.size/ n[2]*n[1]),i=Math.round(e.size/ n[2]*n[0]);
          return Object(T.jsxs)("div", {
            
            className:"overview-info-container",children:[Object(T.jsx)(Le.a, {
              
              fluid:!0,size:"huge",placeholder:"Plushie Name",value:this.props.plushie.name,onChange:this.updateName
            }
            ),Object(T.jsx)(w.a, {
              
              size:"medium",children:"Statistics"
            }
            ),Object(T.jsxs)("center", {
              
              children:[Object(T.jsxs)(De.a, {
                
                children:[Object(T.jsxs)(De.a.Value, {
                  
                  children:[Fe(e.pattern.length),"+"]
                }
                ),Object(T.jsx)(De.a.Label, {
                  
                  children:"Total Pieces"
                }
                )]
              }
              ),Object(T.jsx)("br", {
                
                
              }
              ),Object(T.jsxs)(De.a, {
                
                children:[Object(T.jsx)(De.a.Value, {
                  
                  children:Fe(e.color.length)
                }
                ),Object(T.jsx)(De.a.Label, {
                  
                  children:"Colors"
                }
                )]
              }
              ),Object(T.jsxs)(De.a, {
                
                children:[Object(T.jsx)(De.a.Value, {
                  
                  children:Fe(e.marking.reduce((function(e,t) {
                    
                    return e+t.instances.length
                  }
                  ),0))
                }
                ),Object(T.jsx)(De.a.Label, {
                  
                  children:"Markings"
                }
                )]
              }
              ),Object(T.jsx)("br", {
                
                
              }
              ),Object(T.jsxs)(De.a, {
                
                size:"small",children:[Object(T.jsxs)(De.a.Value, {
                  
                  children:[r,Object(T.jsx)("span", {
                    
                    style: {
                      
                      fontSize:"0.4em"
                    }
                    ,children:"cm"
                  }
                  )]
                }
                ),Object(T.jsx)(De.a.Label, {
                  
                  children:"Length"
                }
                )]
              }
              ),Object(T.jsxs)(De.a, {
                
                size:"small",children:[Object(T.jsxs)(De.a.Value, {
                  
                  children:[a,Object(T.jsx)("span", {
                    
                    style: {
                      
                      fontSize:"0.4em"
                    }
                    ,children:"cm"
                  }
                  )]
                }
                ),Object(T.jsx)(De.a.Label, {
                  
                  children:"Height"
                }
                )]
              }
              ),Object(T.jsxs)(De.a, {
                
                size:"small",children:[Object(T.jsxs)(De.a.Value, {
                  
                  children:[i,Object(T.jsx)("span", {
                    
                    style: {
                      
                      fontSize:"0.4em"
                    }
                    ,children:"cm"
                  }
                  )]
                }
                ),Object(T.jsx)(De.a.Label, {
                  
                  children:"Width"
                }
                )]
              }
              )]
            }
            )]
          }
          )
        }
        
      }
      ]),n
    }
    (r.Component),Te=function(e) {
      
      Object(l.a)(n,e);
      var t=Object(u.a)(n);
      function n() {
        
        return Object(o.a)(this,n),t.apply(this,arguments)
      }
      return Object(c.a)(n,[ {
        
        key:"render",value:function() {
          
          return Object(T.jsxs)(U, {
            
            children:[Object(T.jsx)(L, {
              
              
            }
            ),Object(T.jsx)(D, {
              
              
            }
            ),Object(T.jsx)(F, {
              
              plushie:this.props.plushie,modules:[V,q]
            }
            ),Object(T.jsx)(W, {
              
              
            }
            ),Object(T.jsx)(_, {
              
              
            }
            )]
          }
          )
        }
        
      }
      ]),n
    }
    (r.Component),Ue=function(e) {
      
      Object(l.a)(n,e);
      var t=Object(u.a)(n);
      function n() {
        
        return Object(o.a)(this,n),t.apply(this,arguments)
      }
      return Object(c.a)(n,[ {
        
        key:"render",value:function() {
          
          return Object(T.jsxs)("div", {
            
            className:"plushie-content",children:[Object(T.jsx)(v.a, {
              
              attached:!0,className:"plushie-info",children:Object(T.jsx)(Re, {
                
                plushie:this.props.plushie,updatePlushie:this.props.updatePlushie
              }
              )
            }
            ),Object(T.jsx)("div", {
              
              className:"plushie-render",children:Object(T.jsx)(Te, {
                
                plushie:this.props.plushie
              }
              )
            }
            )]
          }
          )
        }
        
      }
      ]),n
    }
    (r.Component),We=n(247);
    function _e(e,t,n) {
      
      var r=e.faces.map((function(e) {
        
        return t[e]
      }
      )).filter((function(e) {
        
        return 0!==e.seamInfo
      }
      )).map((function(e) {
        
        return function(e) {
          
          var t=e.patternCoordinateIdx;
          switch(e.seamInfo) {
            
            case 1:return[t[0],t[1]];
            case 2:return[t[1],t[2]];
            case 3:return[t[0],t[1],t[2]];
            case 4:return[t[2],t[0]];
            case 5:return[t[2],t[0],t[1]];
            case 6:return[t[1],t[2],t[0]];
            case 7:return[t[0],t[1],t[2]];
            default:return[]
          }
          
        }
        (e)
      }
      ));
      return {
        
        originalPiece:e,edge:Ve(r).map((function(e) {
          
          return e.map((function(e) {
            
            return {
              
              originalIdx:e,coordinates:n[e]
            }
            
          }
          ))
        }
        ))
      }
      
    }
    function Ve(e) {
      
      if(!e.length) return[];
      var t=Object(S.a)(e),n=[];
      for(n.push.apply(n,Object(S.a)(t[0])),t.shift();
      t.length>0;
      ) {
        
        var r=Be(t,n[0]);
        if(!r) return[n].concat(Object(S.a)(Ve(t)));
        r[0]===n[0]?n.unshift.apply(n,Object(S.a)(r.slice(1).reverse())):r[r.length-1]===n[0]&&n.unshift.apply(n,Object(S.a)(r.slice(0,-1))),t.splice(t.indexOf(r),1)
      }
      return[n]
    }
    function Be(e,t) {
      
      return e.filter((function(e) {
        
        return e[0]===t||e[e.length-1]===t
      }
      ))[0]
    }
    function He(e) {
      
      var t=e.size,n=function(e) {
        
        return e.faces.reduce((function(t,n) {
          
          var r=n.nodes.map((function(t) {
            
            return e.nodes[t]
          }
          )),a=r[1][0]-r[0][0],i=r[1][1]-r[0][1],s=r[1][2]-r[0][2],o=r[2][0]-r[0][0],c=r[2][1]-r[0][1],l=r[2][2]-r[0][2],u=.5*Math.sqrt(Math.pow(i*l-s*c,2)+Math.pow(s*o-a*l,2)+Math.pow(a*c-i*o,2));
          t.modelArea+=u,t.modelAreaList.push(u);
          var h=n.patternCoordinateIdx.map((function(t) {
            
            return e.patternCoordinates[t]
          }
          )),d=Math.abs(.5*(h[0][0]*(h[1][1]-h[2][1])+h[1][0]*(h[2][1]-h[0][1])+h[2][0]*(h[0][1]-h[1][1])));
          return t.uvArea+=d,t.uvAreaList.push(d),t
        }
        ), {
          
          modelArea:0,uvArea:0,modelAreaList:[],uvAreaList:[]
        }
        )
      }
      (e),r=n.modelArea,a=n.uvArea,i=-1/ 0,s=1/ 0;
      return e.nodes.forEach((function(e) {
        
        e[2]<s&&(s=e[2]),e[2]>i&&(i=e[2])
      }
      )),t/(i-s)*Math.sqrt(r/ a)
    }
    function Ye(e,t) {
      
      var n=(e.settings.seamAllowance||0)/ 10,r=He(e),a=[];
      return e.pattern.forEach((function(n) {
        
        var r=n;
        "undefined"!==typeof n.linkedWith&&(r=e.pattern[n.linkedWith]),(r.color||0)===t&&(a.push(r),r.flat&&a.push(r))
      }
      )),function(e) {
        
        for(var t=0,n=Array.from(e).sort((function(e,t) {
          
          return t.length-e.length
        }
        )),r=[],a=[];
        n.length>0;
        ) {
          
          r.push( {
            
            x:0,y:t,piece:n[0]
          }
          ),a.push( {
            
            x:n[0].width,y:t,width:150-n[0].width,length:n[0].length
          }
          ),t+=n[0].length,n.splice(0,1);
          e:for(var i=0;
          i<n.length;
          i++) for(var s=0;
          s<a.length;
          s++) if(n[i].width<=a[s].width&&n[i].length<=a[s].length) {
            
            r.push( {
              
              x:a[s].x,y:a[s].y,piece:n[i]
            }
            ),a[s].length-n[i].length<a[s].width-n[i].width?(a.push( {
              
              x:a[s].x,y:a[s].y+n[i].length,width:n[i].width,length:a[s].length-n[i].length
            }
            ),a.push( {
              
              x:a[s].x+n[i].width,y:a[s].y,width:a[s].width-n[i].width,length:a[s].length
            }
            )):(a.push( {
              
              x:a[s].x,y:a[s].y+n[i].length,width:a[s].width,length:a[s].length-n[i].length
            }
            ),a.push( {
              
              x:a[s].x+n[i].width,y:a[s].y,width:a[s].width-n[i].width,length:n[i].length
            }
            )),a.splice(s,1),n.splice(i,1),i--;
            continue e
          }
          
        }
        return {
          
          length:t,layout:r
        }
        
      }
      (a.map((function(t) {
        
        var a=_e(t,e.faces,e.patternCoordinates).edge,i=t.rotation||0,s=Math.sin(i),o=Math.cos(i),c=a.map((function(e) {
          
          return e.map((function(e) {
            
            var t=e.coordinates;
            return[t[0]*o-t[1]*s,t[0]*s+t[1]*o]
          }
          ))
        }
        )),l=[Math.min.apply(Math,Object(S.a)(c.flat().map((function(e) {
          
          return e[0]
        }
        )))),Math.min.apply(Math,Object(S.a)(c.flat().map((function(e) {
          
          return e[1]
        }
        ))))],u=[Math.max.apply(Math,Object(S.a)(c.flat().map((function(e) {
          
          return e[0]
        }
        )))),Math.max.apply(Math,Object(S.a)(c.flat().map((function(e) {
          
          return e[1]
        }
        ))))],h=[u[0]-l[0],u[1]-l[1]];
        return {
          
          length:h[0]*r+2*n,width:h[1]*r+2*n
        }
        
      }
      ))).length
    }
    n(208);
    var $e=a.a.memo((function(e) {
      
      var t=e.plushie;
      return Object(T.jsxs)("div", {
        
        className:"FabricRequirements",children:[Object(T.jsx)(w.a, {
          
          as:"h2",children:"Fabric Needed"
        }
        ),t.color.map((function(e,n) {
          
          var r=e.color,a=e.name,i=Ye(t,n);
          return Object(T.jsxs)("div", {
            
            className:"entry",children:[Object(T.jsx)("div", {
              
              className:"color",style: {
                
                backgroundColor:r
              }
              
            }
            ),Object(T.jsx)("div", {
              
              className:"name",children:a
            }
            ),Object(T.jsxs)("div", {
              
              className:"amount",children:[Math.ceil(i),"cm"]
            }
            )]
          }
          ,n)
        }
        ))]
      }
      )
    }
    )),qe=n(242);
    function Xe(e) {
      
      var t=e.plushie,n=e.view,r=e.dimensions;
      return Object(T.jsxs)("div", {
        
        className:"silhouette-preview",children:[Object(T.jsx)("div", {
          
          className:"dim1-info",children:Object(T.jsxs)(qe.a, {
            
            horizontal:!0,className:"no-margin",children:[Math.round(r[0]),"\xa0cm"]
          }
          )
        }
        ),Object(T.jsx)("div", {
          
          className:"dim2-info",children:Object(T.jsx)(qe.a, {
            
            vertical:!0,className:"no-margin scale-fix",children:Object(T.jsxs)("div", {
              
              className:"rotate",children:[Math.round(r[1]),"\xa0cm"]
            }
            )
          }
          )
        }
        ),Object(T.jsx)("div", {
          
          className:"image",children:Object(T.jsx)(U, {
            
            view:n,children:Object(T.jsx)(F, {
              
              plushie:t,modules:[]
            }
            )
          }
          )
        }
        )]
      }
      )
    }
    n(209);
    function Ge(e) {
      
      function t(t,n) {
        
        return Math.sqrt(Math.pow(n.x-t.x,2)+Math.pow(n.y-t.y,2))*He(e.plushie)
      }
      var n=function(e) {
        
        var t=e.nodes,n=e.size,r=[ {
          
          min:1/ 0,max:-1/ 0
        }
        , {
          
          min:1/ 0,max:-1/ 0
        }
        , {
          
          min:1/ 0,max:-1/ 0
        }
        ];
        return t.forEach((function(e) {
          
          return e.forEach((function(e,t) {
            
            e<r[t].min&&(r[t].min=e),e>r[t].max&&(r[t].max=e)
          }
          ))
        }
        )),r=r.map((function(e) {
          
          var t=e.min;
          return e.max-t
        }
        )), {
          
          length:n,height:n/ r[2]*r[1],width:n/ r[2]*r[0],ranges:r
        }
        
      }
      (e.plushie),r=n.width,a=n.height,i=n.length,s=n.ranges;
      function o(t) {
        
        return function(n) {
          
          var r=+n.target.value,a=i;
          "length"===t?a=r:"width"===t?a=r*s[2]/ s[0]:"height"===t&&(a=r*s[2]/ s[1]),e.updatePlushie( {
            
            size: {
              
              $set:a
            }
            
          }
          )
        }
        
      }
      return Object(T.jsxs)("div", {
        
        className:"Size InfoBox",children:[Object(T.jsx)(w.a, {
          
          as:"h1",children:"Size"
        }
        ),Object(T.jsxs)("div", {
          
          className:"size-inputs",children:[Object(T.jsxs)("div", {
            
            className:"size-input",children:[Object(T.jsx)(Le.a, {
              
              fluid:!0,size:"small",type:"number",value:Math.round(i),onChange:o("length"),label: {
                
                basic:!0,content:"cm"
              }
              ,labelPosition:"right"
            }
            ),Object(T.jsx)("span", {
              
              children:"Length"
            }
            )]
          }
          ),Object(T.jsx)("span", {
            
            className:"separator",children:"x"
          }
          ),Object(T.jsxs)("div", {
            
            className:"size-input",children:[Object(T.jsx)(Le.a, {
              
              fluid:!0,size:"small",type:"number",value:Math.round(r),onChange:o("width"),label: {
                
                basic:!0,content:"cm"
              }
              ,labelPosition:"right"
            }
            ),Object(T.jsx)("span", {
              
              children:"Width"
            }
            )]
          }
          ),Object(T.jsx)("span", {
            
            className:"separator",children:"x"
          }
          ),Object(T.jsxs)("div", {
            
            className:"size-input",children:[Object(T.jsx)(Le.a, {
              
              fluid:!0,size:"small",type:"number",value:Math.round(a),onChange:o("height"),label: {
                
                basic:!0,content:"cm"
              }
              ,labelPosition:"right"
            }
            ),Object(T.jsx)("span", {
              
              children:"Height"
            }
            )]
          }
          )]
        }
        ),Object(T.jsxs)(M.a, {
          
          columns:2,className:"silhouette-container",children:[Object(T.jsx)(M.a.Column, {
            
            children:Object(T.jsx)(Xe, {
              
              plushie:e.plushie,view:"side",dimensions:[i,a]
            }
            )
          }
          ),Object(T.jsx)(M.a.Column, {
            
            children:Object(T.jsx)(Xe, {
              
              plushie:e.plushie,view:"front",dimensions:[r,a]
            }
            )
          }
          )]
        }
        ),Object(T.jsx)(w.a, {
          
          as:"h2",className:"measure",children:"Measure Distance"
        }
        ),1===e.measurePhase&&Object(T.jsx)(ke.a, {
          
          visible:!0,children:"On the plushie model, click on the point where you want to start measuring."
        }
        ),2===e.measurePhase&&!e.invalidMeasure&&Object(T.jsxs)("b", {
          
          children:["Click to stop measuring. Current distance:"," ",Object(T.jsxs)("div", {
            
            className:"measure-result",children:[t(e.point0,e.point1).toFixed(2),"cm"]
          }
          )]
        }
        ),3===e.measurePhase&&!e.invalidMeasure&&Object(T.jsxs)("b", {
          
          children:["Distance between selected points:"," ",Object(T.jsxs)("div", {
            
            className:"measure-result",children:[t(e.point0,e.point1).toFixed(2),"cm",Object(T.jsx)("button", {
              
              className:"reset-btn",onClick:e.resetMeasure,children:"Clear"
            }
            )]
          }
          )]
        }
        ),(2===e.measurePhase||3===e.measurePhase)&&e.invalidMeasure&&Object(T.jsxs)(ke.a, {
          
          warning:!0,visible:!0,children:[Object(T.jsx)(ke.a.Header, {
            
            children:"Invalid Measurement"
          }
          ),Object(T.jsx)("p", {
            
            children:"Both points must be on the same pattern piece to get a valid measurement."
          }
          ),Object(T.jsx)("button", {
            
            className:"reset-btn",onClick:e.resetMeasure,children:"Try Again"
          }
          )]
        }
        ),Object(T.jsx)($e, {
          
          plushie:e.plushie
        }
        ),Object(T.jsx)(We.a, {
          
          style: {
            
            marginTop:"2em"
          }
          ,onSubmit:function(e) {
            
            return e.preventDefault()
          }
          ,children:Object(T.jsxs)(We.a.Field, {
            
            children:[Object(T.jsx)("label", {
              
              children:"Seam Allowance (in mm)"
            }
            ),Object(T.jsx)("input", {
              
              type:"number",value:e.plushie.settings.seamAllowance,onChange:function(t) {
                
                e.updatePlushie( {
                  
                  settings: {
                    
                    seamAllowance: {
                      
                      $set:parseInt(t.target.value,10)||0
                    }
                    
                  }
                  
                }
                )
              }
              
            }
            )]
          }
          )
        }
        )]
      }
      )
    }
    var Je=n(158),Ze=n.n(Je),Qe=[[.5175117514751066,.2711086765711627,.48892613253024275],[.5260398659505797,.27395856503252014,.5433832942155884],[.5308489488971195,.2886238891129609,.5480752546652872],[.5695811001761915,.2886416097744215,.5763734435583088],[.6060457912967556,.293880464908937,.5462030944705075],[.6083915177100476,.3081735166560373,.5490413076002255],[.619745800803152,.27591766722259087,.4901067254524998],[.6126657043363013,.2923048027607314,.4946319547827788],[.576149604838479,.2799027394112125,.4559909910741397],[.5733535705748416,.3047603972750791,.46639154262972765],[.5372241414477965,.2782538872393701,.46154946418072856],[.5377239194780528,.3025585589410428,.4658648144268335],[.5178506591255407,.30433570131825105,.5094849148254561],[.5269129315604058,.30350181498337303,.5580676310890545],[.529752252231465,.3519678702256892,.5555883997965816],[.522524852766223,.3505924884700331,.5066977870401049],[.5658490088889423,.3123401794770743,.5856134302308946],[.6063034792488285,.36556663199446965,.5004959247093396],[.59396256141086,.36429295945198853,.5475071321047623],[.5718435302511073,.358207112076723,.47424124188610595],[.5405517494076961,.3536719148743725,.47392683858784784],[.5042760786760451,.46807101370490106,.5449331137324973],[.5157189650764527,.4693722824858027,.561815550987973],[.519553919265774,.4940399047145266,.5704471282837447],[.543760019788072,.49357930595921845,.5805425060522519],[.5541064402606045,.4319425075289737,.5782625399060989],[.586553017542532,.4453476803008082,.5570678904383186],[.5812526938635749,.4955375313457273,.5664951900402498],[.5956391021162346,.5028477656737866,.5245939476557503],[.6022870728697596,.4514534172726609,.5217302149276267],[.587377489776009,.44450908691522967,.4904832895085377],[.5639237790048925,.4330234678780707,.46681503875010266],[.5511205549520481,.492122796800313,.47234610020849466],[.5782039094363445,.5004000993095402,.48910827693332876],[.5293179114354567,.4224731213560736,.4696964921396868],[.520776967939447,.4891040544319651,.4737003002359986],[.5,.4875751859054288,.5730205467377831],[.530757761326687,.5345324929555756,.578015004416321],[.5,.5350313941822699,.5843532327747325],[.5468635352165844,.5218580205836557,.4623488321438031],[.5,.5448259821815057,.4552278489424364],[.5422940042326538,.5623000311034526,.4634082877318568],[.5,.46923430129370053,.5498113257177559],[.5729608087266874,.5418353436746929,.560808888203854],[.5882729369504403,.5418353436746929,.5205496681529256],[.580344463816163,.5716524332221792,.5179478228044607],[.5642813302679051,.5716524332221792,.5584099536586243],[.5,.4946463297464376,.4739767240957617],[.51197524460512,.4762568056108044,.4952647762166572],[.5735987525392693,.5337779342692672,.48406873309268916],[.5652061734354363,.5733108379380902,.48376775873319416],[.5,.5815897094642176,.4706440399047145],[.5314688951629055,.5919539890408784,.4771678737329035],[.560677852218913,.5953613399773507,.48508693276577985],[.5761808467338145,.5943806121196403,.5209432145095299],[.5644292793320788,.5943806121196403,.5511197012222642],[.5332069044127217,.5846557530773497,.5742478871341536],[.5,.5783455824329176,.5795231988378199],[.6702565158041535,.47521742420956153,.46520185863896085],[.6585384053804358,.47913359809724393,.47108211865274974],[.6631888791773921,.49746709910003034,.46288405149698053],[.6509486091588131,.5060178258778879,.5202360955106734],[.650967852689618,.5216637393733715,.5018906422909123],[.6442148500988942,.5007071651464123,.5076120162697823],[.6798157512683656,.502120249455228,.5108752022416636],[.6770134870846836,.5221418741999168,.5043356320969172],[.6639933695191702,.5036583936404976,.5211923651637638],[.6824386860498708,.5008374858442373,.4897085643403068],[.658878512867323,.5181574019295215,.4674522903493462],[.6520573041889983,.5192380392457274,.4772645067149308],[.6795120542030733,.5200558200836009,.4858130645576618],[.6761188244187024,.49825746828970696,.46774140478697823],[.6732941786704151,.5188170350933703,.4719614603301765],[.6329346338329883,.5858002124633472,.44539482002914677],[.6223135892553723,.597028605023992,.48200252242540476],[.6351890342331799,.6012042204708712,.5036232984242455],[.6619152989300228,.5228557307419327,.507623183978307],[.6636977482761581,.6085416357093478,.5022602380660113],[.6762281941261545,.5961518937572509,.4731093346353097],[.6539657825102609,.5977546445207622,.44834660229390266],[.5953014404498094,.7667289504845954,.5180002002803925],[.6212434735819087,.7525191027807593,.5039769732925634],[.6185348889366773,.7882642150623776,.5135518989257771],[.5701692046284152,.8235049345581509,.5213035346258956],[.5908809660713941,.8074743811843492,.5146135234489575],[.5829616763007381,.8340886457630543,.49633609172657384],[.5996871195710862,.73735986140966,.4382768825664686],[.5976107564415065,.7586492979572321,.42490793562600543],[.6218577898458764,.7441788088577465,.43871754557763354],[.6323633732386631,.7810280475615169,.4882593926427874],[.6351599612729711,.746106946037817,.48350554832064424],[.5566228664831225,.8453129773387811,.4968737107526574],[.5844873144983622,.8388396289367326,.4584606236749883],[.6364094063486117,.7596716970579087,.4562068231930232],[.6342642372132046,.7977940083859337,.45806920010595475],[.6132766518286892,.8234503881470925,.4929585521112045],[.577757385685582,.7841826944819521,.5337257183097811],[.6046771932318149,.7473861562870046,.5052536454261772],[.5969316951566295,.7405456117827631,.4929388009572849],[.6089636551079345,.7121717870456427,.5022028305064878],[.5945568957831286,.7325409951812721,.45258747038480596],[.5971728622836949,.708851101219126,.4684042221321832],[.6063656861541642,.8301489827694255,.4543749036669771],[.5738126926083613,.7559961365266211,.544736017521304],[.5371767479079006,.695816170288173,.5517895791435198],[.5710693127059912,.7024538039891792,.5366185701456694],[.5411952309269845,.7131335944054394,.5545846443084834],[.5275412305338073,.8495089900053622,.5066965872036518],[.5376558979806753,.8577327152022047,.4782679853176936],[.5352041706315109,.7042025194719611,.42603652025277783],[.5675303027925732,.6927174542054729,.4426078768340192],[.5655520032192536,.657494086190713,.47590587652206173],[.5343520560120575,.6545572095865086,.4650619392495115],[.5786603549116228,.6931391505711681,.5052917633073399],[.5753135034209184,.6692850174576204,.5067950660879148],[.585173528654402,.6931617167259969,.4729890279571123],[.5441621495900713,.8136635529372457,.4161862783011423],[.5785610915189099,.8199555414446584,.42736270871385834],[.5725153925172661,.7771382239282459,.4164602563404434],[.5465546234774767,.7905147852154305,.5495923555650721],[.5452492014165454,.7550478042531433,.5588895652069579],[.5418019328442308,.7627583686285223,.4139918697236038],[.5703124927894444,.7272956332413766,.42031985332460836],[.5713707023934891,.7364318802083285,.5368423857917213],[.585368225192689,.7243795691848771,.49114786046086634],[.5869857893216401,.7155205767336944,.44403092901490654],[.5567371278314988,.8496537548881798,.4705611127467856],[.5435457566860886,.8469923330450649,.4362179632130143],[.5,.7586882003468449,.5616323913386575],[.544011939295659,.7417431870055865,.5533077414370902],[.5,.7075880887620548,.5557501469799655],[.5,.7462879367520058,.55660830692924],[.5,.7308014630621118,.42806327475977884],[.5,.660168936972591,.45191182401906443],[.49999575442485844,.8005799824823877,.42069554057708436],[.4999997231146647,.844492566090222,.43930800355520766],[.5,.8612654029004662,.4492781368570376],[.5193318110792898,.861586036118769,.45256725775532747],[.5320209122264258,.6164523881821646,.5691183094119786],[.5,.6128178528280606,.5773406963297003],[.5608590736708812,.6271846483694684,.5472109109435237],[.5700074112974755,.6230770544199667,.5145471632635921],[.5607973743886603,.6191214705195568,.48640550688013906],[.534631617905621,.6173128555092335,.471981672959655],[.5,.6161624430885266,.4672754990627431],[.5,.7921897107563491,.5529973991237502],[.5427820146361588,.8177034945698171,.5384018962953665],[.5000007383608942,.8182346990856322,.5413222520745633],[.5,.6767793343861128,.5622818720402111],[.5304844755007241,.6548587838642301,.5620051712951126],[.5606967265692707,.6688545069087506,.5350418466036783],[.5,.6468541211151833,.5687340848616634],[.5845751332972151,.7409189916574448,.5218465529160179],[.5,.8434076370513188,.5211294198975339],[.5215368797422382,.863558890280494,.5024793928089186],[.5,.8562210597140143,.5149758279102263],[.5328693350414082,.8707633082629044,.4799654770134409],[.5206865648774645,.8825892655247299,.46071793137120076],[.5907452922570862,.7276388326145081,.4468286245905558],[.5844072946364542,.7422466106927579,.4251237677448889],[.5970503866703708,.7981741719513308,.4237861808375043],[.644361137851056,.706779814320694,.48715411253173796],[.6480156089493032,.7308814829240199,.4593521483071692],[.60927427430661,.6981701109664128,.4311930481475909],[.6063936977205877,.6770317615168147,.468853514736299],[.6159047551364538,.790870305985984,.4308951195267845],[.5,.8859039521689812,.453345397842694],[.6494968531981641,.6542572504732431,.48790230285533387],[.6532107623483937,.6767857488963811,.4676928575581851],[.6395223358785249,.6815071976342917,.5002293302789804],[.6374610168521644,.7056426923960826,.43841098736387624],[.6543841101043766,.70270018579006,.45930978485086493],[.6266014355581686,.663891706453551,.4431998576809376],[.6139916159120464,.6599534278865988,.45426424182796005],[.6180387104157803,.6766903618983626,.4994369767444007],[.6182712479498949,.6486400315280101,.48085234074247724],[.6296506353134019,.648186401053641,.4910672868282877],[.6294763821423726,.7176493173392057,.5061246805435443],[.6423978362333995,.6682798313952898,.44730712859754806],[.643581936369904,.6501706998092259,.4467636488318669],[.633183046126328,.6483595928308848,.4414896292597655],[.6198282203379664,.6484986815643282,.4520957220292741],[.6571436416513072,.6534818330916738,.46849799396574554],[.6334330274365678,.628056237257506,.49158626224179286],[.6572577184094599,.6365282824525764,.48955969232501534],[.6229574399551077,.621646387892358,.48123661144034824],[.6233284663044392,.6303997485881154,.45368167508244256],[.6611639705726265,.6373540929651742,.4703044400409421],[.6352221220307509,.6322905062479175,.4468568668947586],[.648732418934896,.637314590657335,.451585699241611],[.5138722783325227,.41831582648888166,.512972885542063],[.5207604009668836,.4205801486135889,.554455385004444],[.5,.5170590439518551,.459326074938093],[.5,.9415028043869711,.5621101569847555],[.5053796051799708,.9309380136799813,.5590431904205058],[.5104345623042768,.9395544084298663,.5604904239206778],[.5,.9845233557395099,.5507617346312487],[.5215670602437883,.980131631288412,.5436051716642931],[.5257988834137378,.9918716618011759,.5204685407496762],[.5,.99961605233502,.5179608825627768],[.5,.8662084522017459,.5273075162370175],[.5115693768510938,.877696840092258,.512488936123476],[.518756720237826,.8717707555554735,.5310731567973965],[.5,.9409062087844641,.44217847382649067],[.5307758973161505,.9392382515244844,.4505827744095189],[.5216657698658307,.9049080694539176,.45837026676056153],[.5003414457660079,.90513894567602,.4503916773805908],[.5,1,.4741743279300698],[.5298499927548337,.9920748956373023,.48426126069584974],[.5344048488159922,.9707289744813244,.4594041566026538],[.5,.9774704401830764,.4524802696124805],[.545456865418037,.9536098002641485,.5170873093298359],[.5486158502087254,.9487023307284576,.4757384993368596],[.5455053664992742,.9730680556465686,.49312740601819505],[.5356675843877281,.9723629671401712,.5339529488749687],[.5358667572389364,.955076877213352,.5412275111423273],[.5357332523597553,.918673377751894,.539316817738382],[.5242487408639377,.8970133301829933,.5451613133963585],[.5343679769188385,.8990478374793834,.5303094147474667],[.5404077228857729,.9170442305864154,.5294154904423797],[.5392028102015634,.9028349828008059,.5080791218304704],[.5066850733884581,.9203235682028572,.554707350659587],[.5237082145418333,.9129206695825769,.5505854048202045],[.5227548983323196,.925355636139443,.5465092835038178],[.5126933005747216,.9248032960430316,.551288416686587],[.5321946116267844,.9284071894200268,.5424541131778038],[.5,.9315248260006405,.5603083718127037],[.5,.8988907973467001,.5707099386145211],[.5096504230346448,.8998304077321151,.5564636343415343],[.5050472504824727,.9017655131931246,.5691579040149296],[.523177425354021,.9325724216668312,.5484547260173459],[.527429045825446,.9393692182880917,.5527448335503806],[.5100394930783281,.9302205576286062,.5537560649425324],[.504378203217223,.9085673860455328,.5661256865602626],[.5075809358908925,.9072323372537219,.5565045210760502],[.5066277581240466,.882763195662868,.553545908973023],[.5181795527563474,.886883295600015,.5490262173494505],[.5075610001467492,.8893602195146937,.5559637640161663],[.5,.8623849887538405,.54422230292917],[.5118822111324518,.8702413332582666,.547253274399828],[.5241658598535646,.9594057948408877,.5548335642249379],[.5,.96496366802925,.5610407796721861],[.5397034188878255,.929845747179692,.5345758485843314],[.535894261182245,.93904812359423,.5423305761706942],[.534486206957021,.892412741893951,.5083282724847044],[.5266219712205382,.8858361152618273,.5347527321660462],[.5279210710663131,.8805735864311417,.51322974283813],[.5423738856518943,.9168800375825695,.47733211288430527],[.5313878600547679,.8974721753311777,.47997202996637683],[.5427224381415088,.9447796961829509,.5271638588955413],[.5440104164263149,.936794738440268,.5171156439291505],[.5059932292306003,.8802841028130626,.5518648458071715],[.5032217454666948,.9199431277521247,.5634618650442416],[.5,.9197868259803355,.5653151508886635],[.5,.9034980770313461,.5723942321092848],[.5250439093994265,.8869907732576757,.4996019081091408],[.5415000816811739,.9138922140766658,.4982222346307872],[.5501648390696283,.9139648503296319,.49961367573589194],[.5460842875878765,.9028743005184215,.5035660293073898],[.5440708697245268,.9360468250020073,.5029203327054189],[.5531257124028941,.9388241233579545,.5072109478615684],[.541263621604809,.9224485247087857,.5122324018603003],[.5562028775769949,.930995744272396,.49673951366013797],[.5443033149635296,.9277774598723927,.5056642202309038],[.5,.8712108011123407,.5134791703776993],[.5,.8672211141681303,.551594698015009],[.5788871240012515,.2549736451308329,.4675806728498238],[.5397485050499271,.2531217437130877,.47300116476431053],[.6036890817651626,.25387888666252567,.4856101076068708],[.611925820572765,.2766109881022371,.5406941838389413],[.6006033792932225,.2547174339005483,.5278532110853812],[.5721517036293207,.2682740629508039,.5767479309743317],[.5725272062915732,.25165042118874253,.5511055800701627],[.5391227903396553,.25096009990022894,.5307627221889447],[.5176970800595488,.2892779384225473,.5001681386198742],[.6186824688204039,.30598026176739596,.49376885704502427],[.5637821060083195,.3586689106684842,.5768800975743922],[.6669959602429577,.4594855839650164,.48346055445365443],[.6629959823937845,.4585859373629994,.4704565423851456],[.6588306578518681,.41671127597069074,.47768564930995555],[.6596246726984598,.41651482582527977,.4868195427515572],[.6539049600316018,.42240722264626696,.4857730546267078],[.6530520147561425,.4226069954157018,.4772672294207282],[.6810361695313532,.47271267331868294,.5227549214060976],[.6629277763061835,.4631639133496572,.5207187527976955],[.6790622078282869,.4626127269421429,.5232661901777695],[.6829300652249555,.46096193657295326,.5110035847421412],[.6834547167878349,.47142626405077703,.5083620063480577],[.6407587211958493,.4412771428386838,.522170324168121],[.6352643008968316,.44161941926069764,.5152707107923442],[.6427977509527163,.44677142469503384,.5124153307718363],[.6483907885786645,.44643994680109755,.51915610426025],[.6472521899322646,.47708704628876736,.505979038857165],[.6349843236752652,.4747274756087093,.5131837337249107],[.6576278218076737,.41689697373558,.5149752279919998],[.6632521936240691,.41069857247150615,.5159730765929443],[.6616757008198575,.41161843170300166,.5254075752135939],[.6574417548623372,.41678151255075074,.5228434785658447],[.6688139432071258,.4605244115955886,.4955693962330673],[.6583597681915972,.4744661881472771,.5178715870421354],[.6430176440565178,.4751205143421988,.5268110608307852],[.660525103808927,.4803971643249858,.506157445308224],[.6672032089164461,.46182595726182546,.5095308316435636],[.6398659967272153,.4594697092057913,.5251021706887338],[.6498611420043361,.45920413002166166,.5183713189248358],[.6424627658445325,.46164284376006587,.5095268168062015],[.6803823509595461,.46402299625004956,.469026660365987],[.6803368956169975,.45686754082443526,.47003987610304193],[.6569469607681169,.41103748012194025,.5102490722033889],[.6576646014097156,.4111913360732675,.5013723590907454],[.6642464888632104,.40417801511978513,.5019576023945044],[.662764275515676,.4045197377711284,.5132323271012597],[.6831486200496364,.46816907726116097,.48610097915884076],[.6493618254496387,.4983627308646852,.4850843023550943],[.682924573665805,.45778763079371027,.48335090786086693],[.6847339731845783,.4592024687096497,.4968186105709283],[.6533853385523143,.41841965848962737,.49618103593879354],[.653427517418395,.418447162432936,.48859391627541227],[.6590705789949247,.412183508524838,.4893396607785461],[.6589283983752369,.41196176951880087,.49879783309536574],[.6332166876945696,.4594774619951803,.5151422821443108],[.5,.908031520626573,.568579075221439],[.5,.8777460795343894,.554169500895724],[.5,.8978954868613293,.5602029246475019],[.5,.8812982876487911,.5569574131895252],[.5,.8881118358328386,.559089199533725],[.6768198519401817,.44210304564639336,.48284356163144526],[.6741393711564855,.44231472448524706,.4721022565231877],[.665839317902206,.44566554466575786,.4830056318477204],[.6630968148033975,.44588193055531194,.47289262571286433],[.6760833369482253,.4411418382048231,.5137603474357187],[.6651894680202053,.4434787965824966,.5127060603739244],[.6739817772531314,.44201411930619916,.5232084595853549],[.6650370887906665,.44335890523230215,.52128373732442],[.6660409365738762,.4422780371783169,.49871509052766033],[.6651800539188043,.4421051684339642,.5098103473895712],[.6792472133798377,.4393249627819961,.4996858966608551],[.677312246361496,.43962506033792925,.5109732196503676],[.6651997127776121,.44391207598471955,.48599913150299817],[.6652620581256155,.44387100465998014,.49569233332195023],[.6761522813967205,.44000646988733527,.48706947791424116],[.6760996731830092,.43976742554784065,.4965282040017314],[.6694784218643428,.4279101802431237,.48454599111567254],[.6685987571540248,.42812144375397443,.47542026579146285],[.6586606502559805,.4317865749376315,.4845764946501138],[.6577177633940974,.4320022686138474,.4760791605944174],[.6717683097350116,.4253012281710523,.5145384875230853],[.6608238169381835,.4275559054565793,.514366680172518],[.6698398495220498,.4261590189398799,.5239866458202773],[.6606911427150084,.42743462967970824,.5222361305828159],[.6614290882811974,.42528576873983015,.5002770929993234],[.6606586086881081,.4251063470425415,.5100528527957573],[.6744886158594383,.4224274352757455,.5005444257905768],[.6727304862752554,.42271373471246837,.5118317949276452],[.658054871289852,.42861116161704726,.4873378259517241],[.6581107098324752,.42856805979984874,.49626696268785514],[.66883600173884,.4243619408185284,.4880008740347085],[.6687825628691229,.4241234041021485,.4974595078270869],[.4824882485248934,.2711086765711627,.48892613253024275],[.4739601340494204,.27395856503252014,.5433832942155884],[.46915105110288047,.2886238891129609,.5480752546652872],[.43041889982380865,.2886416097744215,.5763734435583088],[.3939542087032445,.293880464908937,.5462030944705075],[.3916084822899525,.3081735166560373,.5490413076002255],[.380254199196848,.27591766722259087,.4901067254524998],[.3873342956636988,.2923048027607314,.4946319547827788],[.4238503951615211,.2799027394112125,.4559909910741397],[.4266464294251584,.3047603972750791,.46639154262972765],[.4627758585522035,.2782538872393701,.46154946418072856],[.46227608052194735,.3025585589410428,.4658648144268335],[.48214934087445926,.30433570131825105,.5094849148254561],[.47308706843959425,.30350181498337303,.5580676310890545],[.47024774776853495,.3519678702256892,.5555883997965816],[.4774751472337771,.3505924884700331,.5066977870401049],[.4341509911110578,.3123401794770743,.5856134302308946],[.3936965207511715,.36556663199446965,.5004959247093396],[.40603743858914004,.36429295945198853,.5475071321047623],[.42815646974889277,.358207112076723,.47424124188610595],[.45944825059230393,.3536719148743725,.47392683858784784],[.49572392132395493,.46807101370490106,.5449331137324973],[.48428103492354735,.4693722824858027,.561815550987973],[.4804460807342261,.4940399047145266,.5704471282837447],[.4562399802119281,.49357930595921845,.5805425060522519],[.4458935597393956,.4319425075289737,.5782625399060989],[.41344698245746814,.4453476803008082,.5570678904383186],[.41874730613642513,.4955375313457273,.5664951900402498],[.40436089788376545,.5028477656737866,.5245939476557503],[.3977129271302404,.4514534172726609,.5217302149276267],[.41262251022399105,.44450908691522967,.4904832895085377],[.43607622099510746,.4330234678780707,.46681503875010266],[.44887944504795196,.492122796800313,.47234610020849466],[.4217960905636555,.5004000993095402,.48910827693332876],[.4706820885645434,.4224731213560736,.4696964921396868],[.479223032060553,.4891040544319651,.4737003002359986],[.5,.4875751859054288,.5730205467377831],[.46924223867331316,.5345324929555756,.578015004416321],[.5,.5350313941822699,.5843532327747325],[.45313646478341574,.5218580205836557,.4623488321438031],[.5,.5448259821815057,.4552278489424364],[.4577059957673462,.5623000311034526,.4634082877318568],[.5,.46923430129370053,.5498113257177559],[.42703919127331263,.5418353436746929,.560808888203854],[.41172706304955975,.5418353436746929,.5205496681529256],[.4196555361838371,.5716524332221792,.5179478228044607],[.435718669732095,.5716524332221792,.5584099536586243],[.5,.4946463297464376,.4739767240957617],[.48802475539488005,.4762568056108044,.4952647762166572],[.42640124746073077,.5337779342692672,.48406873309268916],[.43479382656456367,.5733108379380902,.48376775873319416],[.5,.5815897094642176,.4706440399047145],[.46853110483709454,.5919539890408784,.4771678737329035],[.4393221477810871,.5953613399773507,.48508693276577985],[.4238191532661856,.5943806121196403,.5209432145095299],[.4355707206679213,.5943806121196403,.5511197012222642],[.46679309558727844,.5846557530773497,.5742478871341536],[.5,.5783455824329176,.5795231988378199],[.3297434841958466,.47521742420956153,.46520185863896085],[.3414615946195642,.47913359809724393,.47108211865274974],[.33681112082260795,.49746709910003034,.46288405149698053],[.3490513908411869,.5060178258778879,.5202360955106734],[.34903214731038207,.5216637393733715,.5018906422909123],[.3557851499011058,.5007071651464123,.5076120162697823],[.3201842487316345,.502120249455228,.5108752022416636],[.3229865129153165,.5221418741999168,.5043356320969172],[.3360066304808299,.5036583936404976,.5211923651637638],[.3175613139501293,.5008374858442373,.4897085643403068],[.34112148713267704,.5181574019295215,.4674522903493462],[.3479426958110018,.5192380392457274,.4772645067149308],[.3204879457969268,.5200558200836009,.4858130645576618],[.32388117558129775,.49825746828970696,.46774140478697823],[.326705821329585,.5188170350933703,.4719614603301765],[.36706536616701174,.5858002124633472,.44539482002914677],[.3776864107446278,.597028605023992,.48200252242540476],[.36481096576682015,.6012042204708712,.5036232984242455],[.3380847010699773,.5228557307419327,.507623183978307],[.336302251723842,.6085416357093478,.5022602380660113],[.3237718058738456,.5961518937572509,.4731093346353097],[.3460342174897391,.5977546445207622,.44834660229390266],[.4046985595501906,.7667289504845954,.5180002002803925],[.3787565264180914,.7525191027807593,.5039769732925634],[.3814651110633228,.7882642150623776,.5135518989257771],[.42983079537158475,.8235049345581509,.5213035346258956],[.40911903392860605,.8074743811843492,.5146135234489575],[.41703832369926197,.8340886457630543,.49633609172657384],[.4003128804289139,.73735986140966,.4382768825664686],[.4023892435584935,.7586492979572321,.42490793562600543],[.37814221015412364,.7441788088577465,.43871754557763354],[.3676366267613369,.7810280475615169,.4882593926427874],[.36484003872702897,.746106946037817,.48350554832064424],[.4433771335168776,.8453129773387811,.4968737107526574],[.4155126855016378,.8388396289367326,.4584606236749883],[.36359059365138846,.7596716970579087,.4562068231930232],[.3657357627867956,.7977940083859337,.45806920010595475],[.3867233481713108,.8234503881470925,.4929585521112045],[.4222426143144181,.7841826944819521,.5337257183097811],[.3953228067681852,.7473861562870046,.5052536454261772],[.40306830484337064,.7405456117827631,.4929388009572849],[.3910363448920655,.7121717870456427,.5022028305064878],[.4054431042168714,.7325409951812721,.45258747038480596],[.4028271377163052,.708851101219126,.4684042221321832],[.3936343138458358,.8301489827694255,.4543749036669771],[.4261873073916387,.7559961365266211,.544736017521304],[.4628232520920995,.695816170288173,.5517895791435198],[.42893068729400885,.7024538039891792,.5366185701456694],[.4588047690730156,.7131335944054394,.5545846443084834],[.4724587694661928,.8495089900053622,.5066965872036518],[.46234410201932474,.8577327152022047,.4782679853176936],[.4647958293684892,.7042025194719611,.42603652025277783],[.43246969720742684,.6927174542054729,.4426078768340192],[.4344479967807465,.657494086190713,.47590587652206173],[.4656479439879426,.6545572095865086,.4650619392495115],[.42133964508837723,.6931391505711681,.5052917633073399],[.42468649657908175,.6692850174576204,.5067950660879148],[.41482647134559814,.6931617167259969,.4729890279571123],[.45583785040992875,.8136635529372457,.4161862783011423],[.42143890848109017,.8199555414446584,.42736270871385834],[.427484607482734,.7771382239282459,.4164602563404434],[.45344537652252326,.7905147852154305,.5495923555650721],[.4547507985834547,.7550478042531433,.5588895652069579],[.4581980671557693,.7627583686285223,.4139918697236038],[.42968750721055565,.7272956332413766,.42031985332460836],[.4286292976065109,.7364318802083285,.5368423857917213],[.41463177480731095,.7243795691848771,.49114786046086634],[.41301421067835986,.7155205767336944,.44403092901490654],[.44326287216850135,.8496537548881798,.4705611127467856],[.4564542433139114,.8469923330450649,.4362179632130143],[.5,.7586882003468449,.5616323913386575],[.45598806070434095,.7417431870055865,.5533077414370902],[.5,.7075880887620548,.5557501469799655],[.5,.7462879367520058,.55660830692924],[.5,.7308014630621118,.42806327475977884],[.5,.660168936972591,.45191182401906443],[.5000042455751417,.8005799824823877,.42069554057708436],[.5000002768853353,.844492566090222,.43930800355520766],[.5,.8612654029004662,.4492781368570376],[.4806681889207102,.861586036118769,.45256725775532747],[.4679790877735743,.6164523881821646,.5691183094119786],[.5,.6128178528280606,.5773406963297003],[.43914092632911883,.6271846483694684,.5472109109435237],[.4299925887025246,.6230770544199667,.5145471632635921],[.43920262561133977,.6191214705195568,.48640550688013906],[.46536838209437914,.6173128555092335,.471981672959655],[.5,.6161624430885266,.4672754990627431],[.5,.7921897107563491,.5529973991237502],[.4572179853638412,.8177034945698171,.5384018962953665],[.49999926163910585,.8182346990856322,.5413222520745633],[.5,.6767793343861128,.5622818720402111],[.46951552449927597,.6548587838642301,.5620051712951126],[.43930327343072934,.6688545069087506,.5350418466036783],[.5,.6468541211151833,.5687340848616634],[.4154248667027849,.7409189916574448,.5218465529160179],[.5,.8434076370513188,.5211294198975339],[.47846312025776183,.863558890280494,.5024793928089186],[.5,.8562210597140143,.5149758279102263],[.4671306649585918,.8707633082629044,.4799654770134409],[.47931343512253566,.8825892655247299,.46071793137120076],[.40925470774291384,.7276388326145081,.4468286245905558],[.41559270536354587,.7422466106927579,.4251237677448889],[.40294961332962925,.7981741719513308,.4237861808375043],[.355638862148944,.706779814320694,.48715411253173796],[.35198439105069684,.7308814829240199,.4593521483071692],[.39072572569339015,.6981701109664128,.4311930481475909],[.3936063022794124,.6770317615168147,.468853514736299],[.38409524486354635,.790870305985984,.4308951195267845],[.5,.8859039521689812,.453345397842694],[.350503146801836,.6542572504732431,.48790230285533387],[.3467892376516063,.6767857488963811,.4676928575581851],[.3604776641214752,.6815071976342917,.5002293302789804],[.3625389831478356,.7056426923960826,.43841098736387624],[.34561588989562353,.70270018579006,.45930978485086493],[.3733985644418315,.663891706453551,.4431998576809376],[.38600838408795357,.6599534278865988,.45426424182796005],[.3819612895842198,.6766903618983626,.4994369767444007],[.3817287520501052,.6486400315280101,.48085234074247724],[.3703493646865981,.648186401053641,.4910672868282877],[.37052361785762744,.7176493173392057,.5061246805435443],[.3576021637666005,.6682798313952898,.44730712859754806],[.35641806363009604,.6501706998092259,.4467636488318669],[.366816953873672,.6483595928308848,.4414896292597655],[.3801717796620338,.6484986815643282,.4520957220292741],[.3428563583486928,.6534818330916738,.46849799396574554],[.3665669725634322,.628056237257506,.49158626224179286],[.34274228159054015,.6365282824525764,.48955969232501534],[.3770425600448924,.621646387892358,.48123661144034824],[.37667153369556094,.6303997485881154,.45368167508244256],[.3388360294273735,.6373540929651742,.4703044400409421],[.36477787796924915,.6322905062479175,.4468568668947586],[.3512675810651041,.637314590657335,.451585699241611],[.48612772166747736,.41831582648888166,.512972885542063],[.4792395990331164,.4205801486135889,.554455385004444],[.5,.5170590439518551,.459326074938093],[.5,.9415028043869711,.5621101569847555],[.4946203948200292,.9309380136799813,.5590431904205058],[.48956543769572336,.9395544084298663,.5604904239206778],[.5,.9845233557395099,.5507617346312487],[.4784329397562117,.980131631288412,.5436051716642931],[.4742011165862623,.9918716618011759,.5204685407496762],[.5,.99961605233502,.5179608825627768],[.5,.8662084522017459,.5273075162370175],[.4884306231489062,.877696840092258,.512488936123476],[.48124327976217396,.8717707555554735,.5310731567973965],[.5,.9409062087844641,.44217847382649067],[.4692241026838496,.9392382515244844,.4505827744095189],[.4783342301341694,.9049080694539176,.45837026676056153],[.49965855423399214,.90513894567602,.4503916773805908],[.5,1,.4741743279300698],[.4701500072451663,.9920748956373023,.48426126069584974],[.46559515118400785,.9707289744813244,.4594041566026538],[.5,.9774704401830764,.4524802696124805],[.45454313458196316,.9536098002641485,.5170873093298359],[.4513841497912746,.9487023307284576,.4757384993368596],[.45449463350072594,.9730680556465686,.49312740601819505],[.46433241561227195,.9723629671401712,.5339529488749687],[.4641332427610637,.955076877213352,.5412275111423273],[.4642667476402448,.918673377751894,.539316817738382],[.4757512591360624,.8970133301829933,.5451613133963585],[.4656320230811616,.8990478374793834,.5303094147474667],[.45959227711422723,.9170442305864154,.5294154904423797],[.46079718979843676,.9028349828008059,.5080791218304704],[.4933149266115419,.9203235682028572,.554707350659587],[.4762917854581668,.9129206695825769,.5505854048202045],[.4772451016676804,.925355636139443,.5465092835038178],[.4873066994252784,.9248032960430316,.551288416686587],[.4678053883732156,.9284071894200268,.5424541131778038],[.5,.9315248260006405,.5603083718127037],[.5,.8988907973467001,.5707099386145211],[.4903495769653552,.8998304077321151,.5564636343415343],[.4949527495175273,.9017655131931246,.5691579040149296],[.47682257464597905,.9325724216668312,.5484547260173459],[.4725709541745541,.9393692182880917,.5527448335503806],[.4899605069216719,.9302205576286062,.5537560649425324],[.49562179678277707,.9085673860455328,.5661256865602626],[.49241906410910763,.9072323372537219,.5565045210760502],[.4933722418759535,.882763195662868,.553545908973023],[.4818204472436527,.886883295600015,.5490262173494505],[.4924389998532508,.8893602195146937,.5559637640161663],[.5,.8623849887538405,.54422230292917],[.4881177888675482,.8702413332582666,.547253274399828],[.47583414014643544,.9594057948408877,.5548335642249379],[.5,.96496366802925,.5610407796721861],[.46029658111217464,.929845747179692,.5345758485843314],[.4641057388177551,.93904812359423,.5423305761706942],[.46551379304297913,.892412741893951,.5083282724847044],[.4733780287794618,.8858361152618273,.5347527321660462],[.4720789289336869,.8805735864311417,.51322974283813],[.45762611434810585,.9168800375825695,.47733211288430527],[.4686121399452321,.8974721753311777,.47997202996637683],[.45727756185849133,.9447796961829509,.5271638588955413],[.45598958357368524,.936794738440268,.5171156439291505],[.4940067707693998,.8802841028130626,.5518648458071715],[.49677825453330515,.9199431277521247,.5634618650442416],[.5,.9197868259803355,.5653151508886635],[.5,.9034980770313461,.5723942321092848],[.47495609060057353,.8869907732576757,.4996019081091408],[.4584999183188261,.9138922140766658,.4982222346307872],[.4498351609303717,.9139648503296319,.49961367573589194],[.4539157124121236,.9028743005184215,.5035660293073898],[.45592913027547327,.9360468250020073,.5029203327054189],[.446874287597106,.9388241233579545,.5072109478615684],[.4587363783951911,.9224485247087857,.5122324018603003],[.4437971224230052,.930995744272396,.49673951366013797],[.45569668503647043,.9277774598723927,.5056642202309038],[.5,.8712108011123407,.5134791703776993],[.5,.8672211141681303,.551594698015009],[.4211128759987485,.2549736451308329,.4675806728498238],[.460251494950073,.2531217437130877,.47300116476431053],[.39631091823483755,.25387888666252567,.4856101076068708],[.38807417942723504,.2766109881022371,.5406941838389413],[.39939662070677756,.2547174339005483,.5278532110853812],[.42784829637067934,.2682740629508039,.5767479309743317],[.42747279370842683,.25165042118874253,.5511055800701627],[.4608772096603448,.25096009990022894,.5307627221889447],[.48230291994045127,.2892779384225473,.5001681386198742],[.38131753117959616,.30598026176739596,.49376885704502427],[.43621789399168054,.3586689106684842,.5768800975743922],[.3330040397570424,.4594855839650164,.48346055445365443],[.33700401760621557,.4585859373629994,.4704565423851456],[.3411693421481318,.41671127597069074,.47768564930995555],[.3403753273015402,.41651482582527977,.4868195427515572],[.3460950399683982,.42240722264626696,.4857730546267078],[.34694798524385756,.4226069954157018,.4772672294207282],[.31896383046864696,.47271267331868294,.5227549214060976],[.33707222369381656,.4631639133496572,.5207187527976955],[.32093779217171325,.4626127269421429,.5232661901777695],[.3170699347750446,.46096193657295326,.5110035847421412],[.3165452832121653,.47142626405077703,.5083620063480577],[.35924127880415074,.4412771428386838,.522170324168121],[.36473569910316844,.44161941926069764,.5152707107923442],[.35720224904728376,.44677142469503384,.5124153307718363],[.35160921142133555,.44643994680109755,.51915610426025],[.3527478100677354,.47708704628876736,.505979038857165],[.36501567632473486,.4747274756087093,.5131837337249107],[.34237217819232646,.41689697373558,.5149752279919998],[.336747806375931,.41069857247150615,.5159730765929443],[.33832429918014256,.41161843170300166,.5254075752135939],[.3425582451376628,.41678151255075074,.5228434785658447],[.3311860567928741,.4605244115955886,.4955693962330673],[.3416402318084028,.4744661881472771,.5178715870421354],[.3569823559434822,.4751205143421988,.5268110608307852],[.33947489619107307,.4803971643249858,.506157445308224],[.33279679108355387,.46182595726182546,.5095308316435636],[.3601340032727847,.4594697092057913,.5251021706887338],[.350138857995664,.45920413002166166,.5183713189248358],[.35753723415546745,.46164284376006587,.5095268168062015],[.3196176490404539,.46402299625004956,.469026660365987],[.3196631043830026,.45686754082443526,.47003987610304193],[.34305303923188324,.41103748012194025,.5102490722033889],[.3423353985902845,.4111913360732675,.5013723590907454],[.3357535111367897,.40417801511978513,.5019576023945044],[.3372357244843242,.4045197377711284,.5132323271012597],[.3168513799503637,.46816907726116097,.48610097915884076],[.35063817455036134,.4983627308646852,.4850843023550943],[.3170754263341951,.45778763079371027,.48335090786086693],[.3152660268154218,.4592024687096497,.4968186105709283],[.34661466144768577,.41841965848962737,.49618103593879354],[.34657248258160506,.418447162432936,.48859391627541227],[.34092942100507534,.412183508524838,.4893396607785461],[.3410716016247632,.41196176951880087,.49879783309536574],[.36678331230543043,.4594774619951803,.5151422821443108],[.5,.908031520626573,.568579075221439],[.5,.8777460795343894,.554169500895724],[.5,.8978954868613293,.5602029246475019],[.5,.8812982876487911,.5569574131895252],[.5,.8881118358328386,.559089199533725],[.3231801480598184,.44210304564639336,.48284356163144526],[.32586062884351463,.44231472448524706,.4721022565231877],[.3341606820977941,.44566554466575786,.4830056318477204],[.3369031851966025,.44588193055531194,.47289262571286433],[.32391666305177486,.4411418382048231,.5137603474357187],[.3348105319797948,.4434787965824966,.5127060603739244],[.3260182227468687,.44201411930619916,.5232084595853549],[.3349629112093337,.44335890523230215,.52128373732442],[.3339590634261238,.4422780371783169,.49871509052766033],[.33481994608119575,.4421051684339642,.5098103473895712],[.32075278662016227,.4393249627819961,.4996858966608551],[.3226877536385041,.43962506033792925,.5109732196503676],[.3348002872223879,.44391207598471955,.48599913150299817],[.33473794187438455,.44387100465998014,.49569233332195023],[.32384771860327966,.44000646988733527,.48706947791424116],[.3239003268169908,.43976742554784065,.4965282040017314],[.33052157813565725,.4279101802431237,.48454599111567254],[.3314012428459752,.42812144375397443,.47542026579146285],[.3413393497440196,.4317865749376315,.4845764946501138],[.3422822366059027,.4320022686138474,.4760791605944174],[.32823169026498855,.4253012281710523,.5145384875230853],[.33917618306181657,.4275559054565793,.514366680172518],[.3301601504779503,.4261590189398799,.5239866458202773],[.33930885728499166,.42743462967970824,.5222361305828159],[.33857091171880266,.42528576873983015,.5002770929993234],[.339341391311892,.4251063470425415,.5100528527957573],[.3255113841405618,.4224274352757455,.5005444257905768],[.32726951372474467,.42271373471246837,.5118317949276452],[.34194512871014815,.42861116161704726,.4873378259517241],[.3418892901675249,.42856805979984874,.49626696268785514],[.33116399826116016,.4243619408185284,.4880008740347085],[.3312174371308773,.4241234041021485,.4974595078270869],[.5648773720997415,0,.5800140703897899],[.5967577188709354,0,.5860081302763962],[.5955023207605856,.018151725780147503,.579999349319462],[.5717425593988266,.018151725780147503,.5783500818196166],[.5936565108202174,.025484618558147303,.5599767093285438],[.5684408402177796,.02520657953392814,.5599941992522249],[.5617364310034048,.03630617426609234,.4731889853167706],[.5691423292148178,0,.4505790364574921],[.5591647200089342,0,.47601796893531123],[.5571556861633937,0,.5586358920922471],[.6083720895890191,0,.5176082690882442],[.6213387221372595,0,.553331507428372],[.6107833455316707,.02528069250868266,.5186501886050608],[.6163106228904798,.009424300010798527,.5546920296710325],[.5855482468082043,.05658267196194487,.5073274242926271],[.569435043161809,.045086623577155475,.4986038287704168],[.5732105592991479,.0327451058209604,.524099891922424],[.5654224670298786,0,.514882840585114],[.5933792101568924,0,.4503974919726326],[.6042436830918124,0,.4751326280756192],[.5955818329993788,.035040346808111994,.4525242020856849],[.5712242300511038,.03724370801149258,.44612275157570824],[.5914981896313826,.036730870222920375,.5301681109313408],[.6053548700900155,.03634272313035484,.4814627344641945],[.5625671793044825,.07937070423939135,.4822912676825897],[.5735682028572722,.0800906984063403,.45121942609053595],[.5835280914016951,.08229082928080879,.5068880072654711],[.601512624586864,.08110760594786617,.4852660775777332],[.5935694303822587,.0802425700127644,.46177794072992506],[.5553907728884955,.1464266563050021,.47055737479475873],[.5565981775407229,.1422719918484957,.5009703677314138],[.580310545362586,.14541219458393823,.5167493246305196],[.6043783878074466,.14676113379007108,.49668981274244767],[.6020445674635735,.14890727202415177,.4677954435749219],[.5702952797510985,.14988726152096807,.44790557010229065],[.5385081510427964,.2064682260233451,.47513821192988154],[.5400766141722837,.20535330107311522,.5161525905853448],[.5759883652782098,.2086091495836106,.539048561996011],[.6074759963488054,.21486306635741648,.5163561474543623],[.6086415913153992,.22171731668575634,.47782252296071637],[.5702090299691458,.22688376630508514,.45248405371206324],[.5418924282013252,.25412268420027667,.47895733750753355],[.5793898554750845,.25526142128934426,.4685077772475936],[.5417937647268388,.25306682812158215,.5255229441033115],[.5717408980868146,.2531402027354425,.5504505616619026],[.598473069670811,.2544317343820519,.5288496291120933],[.5978325877426554,.2555588884345918,.48707169299692377],[.4351226279002586,0,.5800140703897899],[.4032422811290646,0,.5860081302763962],[.4044976792394145,.018151725780147503,.579999349319462],[.4282574406011735,.018151725780147503,.5783500818196166],[.4063434891797826,.025484618558147303,.5599767093285438],[.4315591597822205,.02520657953392814,.5599941992522249],[.43826356899659524,.03630617426609234,.4731889853167706],[.4308576707851822,0,.4505790364574921],[.44083527999106586,0,.47601796893531123],[.44284431383660633,0,.5586358920922471],[.39162791041098094,0,.5176082690882442],[.3786612778627406,0,.553331507428372],[.3892166544683294,.02528069250868266,.5186501886050608],[.3836893771095202,.009424300010798527,.5546920296710325],[.4144517531917957,.05658267196194487,.5073274242926271],[.430564956838191,.045086623577155475,.4986038287704168],[.4267894407008522,.0327451058209604,.524099891922424],[.43457753297012136,0,.514882840585114],[.40662078984310757,0,.4503974919726326],[.39575631690818763,0,.4751326280756192],[.40441816700062116,.035040346808111994,.4525242020856849],[.4287757699488962,.03724370801149258,.44612275157570824],[.4085018103686175,.036730870222920375,.5301681109313408],[.3946451299099846,.03634272313035484,.4814627344641945],[.43743282069551753,.07937070423939135,.4822912676825897],[.42643179714272794,.0800906984063403,.45121942609053595],[.41647190859830496,.08229082928080879,.5068880072654711],[.39848737541313606,.08110760594786617,.4852660775777332],[.4064305696177414,.0802425700127644,.46177794072992506],[.4446092271115045,.1464266563050021,.47055737479475873],[.4434018224592771,.1422719918484957,.5009703677314138],[.4196894546374141,.14541219458393823,.5167493246305196],[.3956216121925535,.14676113379007108,.49668981274244767],[.3979554325364266,.14890727202415177,.4677954435749219],[.4297047202489015,.14988726152096807,.44790557010229065],[.46149184895720374,.2064682260233451,.47513821192988154],[.4599233858277164,.20535330107311522,.5161525905853448],[.42401163472179026,.2086091495836106,.539048561996011],[.39252400365119466,.21486306635741648,.5163561474543623],[.39135840868460087,.22171731668575634,.47782252296071637],[.4297909700308543,.22688376630508514,.45248405371206324],[.4581075717986749,.25412268420027667,.47895733750753355],[.4206101445249156,.25526142128934426,.4685077772475936],[.4582062352731613,.25306682812158215,.5255229441033115],[.4282591019131854,.2531402027354425,.5504505616619026],[.401526930329189,.2544317343820519,.5288496291120933],[.40216741225734465,.2555588884345918,.48707169299692377]],Ke=[[0,1,2],[3,4,5],[4,6,7],[7,8,9],[8,10,9],[10,11,9],[12,13,15],[13,14,15],[13,3,16],[3,5,16],[5,17,18],[17,9,19],[9,11,19],[11,20,19],[21,22,23],[22,24,23],[25,26,24],[26,27,24],[28,27,29],[27,26,29],[30,31,33],[31,32,33],[31,34,32],[34,35,32],[36,23,38],[23,37,38],[39,40,41],[42,21,36],[21,23,36],[43,44,46],[44,45,46],[47,48,42],[48,21,42],[45,44,50],[44,49,50],[37,43,46],[51,41,40],[50,41,53],[41,52,53],[54,45,53],[45,50,53],[46,45,55],[45,54,55],[56,46,55],[38,37,57],[37,56,57],[58,59,60],[61,62,63],[64,65,66],[64,67,65],[68,60,69],[70,71,72],[73,69,74],[74,62,75],[75,76,77],[77,65,78],[79,78,72],[73,79,68],[80,81,82],[83,84,85],[86,87,88],[89,81,90],[91,85,92],[93,89,90],[94,95,89],[84,95,85],[84,96,80],[97,80,98],[97,98,99],[100,86,101],[82,89,95],[82,95,84],[102,95,94],[85,95,102],[103,80,96],[81,80,97],[104,105,106],[107,91,108],[109,110,112],[110,111,112],[113,114,115],[116,117,118],[119,120,96],[120,103,96],[121,118,122],[106,105,123],[113,115,124],[109,122,110],[115,114,110],[114,111,110],[125,115,110],[108,126,127],[128,129,120],[130,106,131],[130,104,106],[132,109,133],[109,112,133],[134,121,132],[134,116,121],[135,127,134],[136,137,135],[137,127,135],[57,56,139],[56,138,139],[56,55,138],[55,140,138],[55,54,140],[54,141,140],[142,141,53],[141,54,53],[143,142,52],[142,53,52],[144,143,51],[143,52,51],[128,120,145],[120,119,145],[131,106,129],[106,123,129],[129,123,120],[123,103,120],[146,119,83],[119,96,83],[145,119,147],[119,146,147],[148,104,130],[149,150,104],[148,149,104],[151,149,148],[131,129,128],[133,112,144],[112,143,144],[112,111,143],[111,142,143],[111,114,142],[114,141,142],[140,141,150],[141,114,150],[138,140,149],[140,150,149],[139,138,151],[138,149,151],[123,124,152],[105,113,124],[150,114,105],[114,113,105],[147,146,153],[146,107,153],[107,83,91],[153,107,155],[107,154,155],[107,108,154],[108,156,154],[108,137,156],[137,157,156],[98,100,101],[158,159,100],[159,86,100],[159,87,86],[160,118,117],[123,152,103],[98,80,152],[84,80,82],[98,158,100],[118,87,159],[108,91,126],[90,161,162],[99,98,101],[86,88,163],[93,90,162],[101,163,164],[159,158,125],[122,159,125],[110,122,125],[158,124,125],[105,124,123],[146,83,107],[165,94,93],[92,85,102],[87,160,165],[122,118,159],[127,92,117],[102,165,160],[137,108,127],[157,137,166],[137,136,166],[134,127,116],[124,98,152],[98,124,158],[165,102,94],[117,92,102],[167,168,169],[170,162,171],[163,170,172],[164,163,173],[174,175,176],[127,117,116],[116,118,121],[94,89,93],[83,85,91],[83,96,84],[62,69,63],[71,60,72],[162,161,171],[161,177,169],[99,164,174],[68,69,73],[65,70,78],[69,62,74],[62,76,75],[178,168,179],[172,180,181],[175,173,181],[171,161,168],[170,171,178],[88,93,162],[168,167,182],[167,183,184],[176,175,183],[175,185,183],[181,180,186],[179,168,182],[175,181,185],[181,186,185],[78,187,77],[77,183,75],[183,185,75],[185,74,75],[180,188,186],[189,187,79],[187,78,79],[185,186,74],[186,73,74],[99,101,164],[174,164,175],[76,65,77],[172,178,180],[180,178,179],[179,188,180],[189,79,188],[188,79,73],[186,188,73],[189,188,179],[182,184,187],[179,182,189],[182,187,189],[99,177,97],[169,177,174],[177,99,174],[167,169,176],[97,177,81],[176,169,174],[161,90,177],[132,121,109],[167,176,183],[182,167,184],[88,87,165],[163,88,170],[88,165,93],[162,170,88],[72,60,68],[77,184,183],[178,171,168],[82,81,89],[175,164,173],[173,163,172],[181,173,172],[68,79,72],[124,115,125],[190,191,21],[39,41,49],[41,50,49],[39,192,40],[21,191,22],[191,25,22],[25,24,22],[37,23,24],[33,28,30],[28,29,30],[24,27,43],[27,28,43],[28,44,43],[28,33,44],[33,49,44],[33,32,49],[32,39,49],[32,35,39],[35,47,192],[35,192,39],[193,194,195],[196,197,199],[197,198,199],[200,201,202],[203,204,206],[204,205,206],[199,198,207],[207,208,210],[208,209,210],[211,212,213],[214,215,211],[216,217,218],[219,218,220],[221,222,224],[222,223,224],[216,225,223],[226,194,193],[227,228,229],[195,230,231],[230,232,223],[232,224,223],[233,229,234],[221,234,222],[235,236,237],[238,202,239],[240,241,195],[225,242,243],[216,219,242],[231,240,195],[197,240,214],[198,197,214],[216,242,225],[244,245,246],[247,220,248],[218,217,245],[243,249,215],[249,242,250],[222,216,223],[219,216,218],[239,245,236],[236,251,239],[244,218,245],[243,231,225],[215,240,243],[240,231,243],[252,221,194],[226,253,194],[224,232,221],[227,229,254],[229,228,234],[234,228,217],[241,193,195],[251,236,235],[248,220,255],[220,256,258],[256,257,258],[259,250,260],[261,219,220],[262,259,260],[257,256,262],[212,259,247],[259,256,247],[210,209,203],[209,204,203],[261,257,263],[262,256,259],[209,213,212],[204,209,212],[205,204,247],[208,198,213],[209,208,213],[255,244,246],[255,220,244],[196,241,197],[241,240,197],[223,225,230],[248,205,247],[214,211,213],[261,258,257],[234,217,222],[236,217,228],[202,246,245],[200,202,238],[264,201,200],[201,255,246],[202,201,246],[238,239,265],[260,250,263],[250,261,263],[263,262,260],[263,257,262],[201,154,255],[154,156,255],[156,248,255],[156,157,248],[157,205,248],[157,166,205],[166,206,205],[10,8,267],[8,266,267],[8,6,266],[6,268,266],[6,269,268],[269,270,268],[269,271,270],[271,272,270],[271,1,272],[1,273,272],[1,0,273],[48,190,21],[11,12,20],[12,15,20],[10,0,274],[273,0,267],[267,0,10],[1,271,2],[271,3,2],[271,269,3],[269,4,3],[269,6,4],[4,7,275],[4,275,5],[5,275,17],[275,9,17],[2,3,13],[12,2,13],[0,2,274],[7,9,275],[6,8,7],[14,276,191],[276,25,191],[15,14,190],[14,191,190],[20,15,34],[15,190,34],[19,20,31],[20,34,31],[17,19,30],[19,31,30],[18,17,26],[17,29,26],[276,18,25],[18,26,25],[104,150,105],[220,258,261],[172,170,178],[51,52,41],[152,80,103],[277,59,278],[279,280,282],[280,281,282],[283,284,285],[59,58,278],[283,285,287],[285,286,287],[288,289,291],[289,290,291],[63,292,293],[294,295,297],[295,296,297],[298,59,277],[299,284,283],[204,212,247],[66,76,61],[293,61,63],[76,62,61],[65,67,70],[293,300,61],[24,43,37],[17,30,29],[47,35,48],[34,48,35],[34,190,48],[77,187,184],[155,154,264],[154,201,264],[177,90,81],[169,168,161],[274,2,12],[11,274,12],[10,274,11],[16,5,276],[5,18,276],[13,16,14],[16,276,14],[300,66,61],[299,66,300],[283,64,66],[283,287,64],[287,67,64],[247,256,220],[101,86,163],[301,302,299],[299,300,304],[300,303,304],[304,290,305],[306,58,71],[278,58,307],[58,306,307],[308,309,311],[309,310,311],[67,312,71],[312,306,71],[70,67,71],[66,65,76],[58,60,71],[60,313,69],[59,313,60],[301,313,59],[312,314,306],[314,307,306],[312,315,314],[316,317,319],[317,318,319],[312,287,315],[67,287,312],[315,287,286],[283,66,299],[293,292,320],[292,305,320],[300,293,303],[293,320,303],[239,202,245],[233,234,221],[233,253,321],[254,229,321],[229,233,321],[239,322,265],[237,236,228],[323,237,228],[324,235,325],[235,237,325],[322,251,324],[251,235,324],[239,251,322],[194,253,252],[323,228,227],[325,237,323],[245,217,236],[232,230,195],[225,231,230],[72,78,70],[207,198,208],[250,211,249],[259,211,250],[222,217,216],[220,218,244],[56,37,46],[307,314,327],[314,326,327],[314,277,326],[277,328,326],[277,278,328],[278,329,328],[278,307,329],[307,327,329],[302,286,331],[286,330,331],[286,285,330],[285,332,330],[285,284,332],[284,333,332],[284,302,333],[302,331,333],[302,298,335],[298,334,335],[298,315,334],[315,336,334],[315,286,336],[286,337,336],[286,302,337],[302,335,337],[298,277,339],[277,338,339],[277,314,338],[314,340,338],[314,315,340],[315,341,340],[315,298,341],[298,339,341],[327,326,343],[326,342,343],[326,328,342],[328,344,342],[328,329,344],[329,345,344],[329,327,345],[327,343,345],[331,330,347],[330,346,347],[330,332,346],[332,348,346],[332,333,348],[333,349,348],[333,331,349],[331,347,349],[335,334,351],[334,350,351],[334,336,350],[336,352,350],[336,337,352],[337,353,352],[337,335,353],[335,351,353],[339,338,355],[338,354,355],[338,340,354],[340,356,354],[340,341,356],[341,357,356],[341,339,357],[339,355,357],[299,302,284],[304,291,290],[343,342,279],[342,280,279],[342,344,280],[344,281,280],[344,345,281],[345,282,281],[345,343,282],[343,279,282],[347,346,294],[346,295,294],[346,348,295],[348,296,295],[348,349,296],[349,297,296],[349,347,297],[347,294,297],[351,350,308],[350,309,308],[350,352,309],[352,310,309],[352,353,310],[353,311,310],[353,351,311],[351,308,311],[355,354,316],[354,317,316],[354,356,317],[356,318,317],[356,357,318],[357,319,318],[357,355,319],[355,316,319],[320,305,289],[305,290,289],[303,320,288],[320,289,288],[304,303,291],[303,288,291],[292,304,305],[299,304,301],[63,301,292],[63,69,313],[301,304,292],[301,59,298],[301,298,302],[102,160,117],[87,118,160],[121,122,109],[63,313,301],[252,253,233],[233,221,252],[195,194,232],[221,232,194],[126,91,92],[127,126,92],[214,240,215],[242,249,243],[211,215,249],[219,261,242],[250,242,261],[213,198,214],[259,212,211],[358,360,359],[361,363,362],[362,365,364],[365,367,366],[366,367,368],[367,369,368],[370,373,371],[373,372,371],[371,374,361],[361,374,363],[363,376,375],[375,377,367],[367,377,369],[377,378,369],[379,381,380],[380,381,382],[383,382,384],[382,385,384],[386,387,385],[387,384,385],[388,391,389],[391,390,389],[389,390,392],[390,393,392],[394,396,381],[396,395,381],[397,399,398],[400,394,379],[394,381,379],[401,404,402],[404,403,402],[405,400,406],[400,379,406],[403,408,402],[408,407,402],[395,404,401],[409,398,399],[408,411,399],[411,410,399],[412,411,403],[411,408,403],[404,413,403],[413,412,403],[414,413,404],[396,415,395],[415,414,395],[416,418,417],[419,421,420],[422,424,423],[422,423,425],[426,427,418],[428,430,429],[431,432,427],[432,433,420],[433,435,434],[435,436,423],[437,430,436],[431,426,437],[438,440,439],[441,443,442],[444,446,445],[447,448,439],[449,450,443],[451,448,447],[452,447,453],[442,443,453],[442,438,454],[455,456,438],[455,457,456],[458,459,444],[440,453,447],[440,442,453],[460,452,453],[443,460,453],[461,454,438],[439,455,438],[462,464,463],[465,466,449],[467,470,468],[470,469,468],[471,473,472],[474,476,475],[477,454,478],[454,461,478],[479,480,476],[464,481,463],[471,482,473],[467,468,480],[473,468,472],[468,469,472],[483,468,473],[466,485,484],[486,478,487],[488,489,464],[488,464,462],[490,491,467],[491,470,467],[492,490,479],[492,479,474],[493,492,485],[494,493,495],[493,485,495],[415,497,414],[497,496,414],[414,496,413],[496,498,413],[413,498,412],[498,499,412],[500,411,499],[411,412,499],[501,410,500],[410,411,500],[502,409,501],[409,410,501],[486,503,478],[503,477,478],[489,487,464],[464,487,481],[487,478,481],[478,461,481],[504,441,477],[441,454,477],[503,505,477],[505,504,477],[506,488,462],[507,462,508],[506,462,507],[509,506,507],[489,486,487],[491,502,470],[502,501,470],[470,501,469],[501,500,469],[469,500,472],[500,499,472],[498,508,499],[508,472,499],[496,507,498],[507,508,498],[497,509,496],[509,507,496],[481,510,482],[463,482,471],[508,463,472],[463,471,472],[505,511,504],[511,465,504],[465,449,441],[511,513,465],[513,512,465],[465,512,466],[512,514,466],[466,514,495],[514,515,495],[456,459,458],[516,458,517],[458,444,517],[517,444,445],[518,475,476],[481,461,510],[456,510,438],[442,440,438],[456,458,516],[476,517,445],[466,484,449],[448,520,519],[457,459,456],[444,521,446],[451,520,448],[459,522,521],[517,483,516],[480,483,517],[468,483,480],[516,483,482],[463,481,482],[504,465,441],[523,451,452],[450,460,443],[445,523,518],[480,517,476],[485,475,450],[460,518,523],[495,485,466],[515,524,495],[524,494,495],[492,474,485],[482,510,456],[456,516,482],[523,452,460],[475,460,450],[525,527,526],[528,529,520],[521,530,528],[522,531,521],[532,534,533],[485,474,475],[474,479,476],[452,451,447],[441,449,443],[441,442,454],[420,421,427],[429,430,418],[520,529,519],[519,527,535],[457,532,522],[426,431,427],[423,436,428],[427,432,420],[420,433,434],[536,537,526],[530,539,538],[533,539,531],[529,526,519],[528,536,529],[446,520,451],[526,540,525],[525,542,541],[534,541,533],[541,543,533],[539,544,538],[537,540,526],[533,543,539],[543,544,539],[436,435,545],[435,433,541],[541,433,543],[433,432,543],[538,544,546],[547,437,545],[437,436,545],[543,432,544],[432,431,544],[457,522,459],[532,533,522],[434,435,423],[530,538,536],[538,537,536],[537,538,546],[547,546,437],[546,431,437],[544,431,546],[547,537,546],[540,545,542],[537,547,540],[547,545,540],[457,455,535],[527,532,535],[532,457,535],[525,534,527],[455,439,535],[534,532,527],[519,535,448],[490,467,479],[525,541,534],[540,542,525],[446,523,445],[521,528,446],[446,451,523],[520,446,528],[430,426,418],[435,541,542],[536,526,529],[440,447,439],[533,531,522],[531,530,521],[539,530,531],[426,430,437],[482,483,473],[548,379,549],[397,407,399],[407,408,399],[397,398,550],[379,380,549],[549,380,383],[380,382,383],[395,382,381],[391,388,386],[388,387,386],[382,401,385],[385,401,386],[401,402,386],[386,402,391],[402,407,391],[391,407,390],[407,397,390],[390,397,393],[393,550,405],[393,397,550],[551,553,552],[554,557,555],[557,556,555],[558,560,559],[561,564,562],[564,563,562],[557,565,556],[565,568,566],[568,567,566],[569,571,570],[572,569,573],[574,576,575],[577,578,576],[579,582,580],[582,581,580],[574,581,583],[584,551,552],[585,587,586],[553,589,588],[588,581,590],[581,582,590],[591,592,587],[579,580,592],[593,595,594],[596,597,560],[598,553,599],[583,601,600],[574,600,577],[589,553,598],[555,572,598],[556,572,555],[574,583,600],[602,604,603],[605,606,578],[576,603,575],[601,573,607],[607,608,600],[580,581,574],[577,576,574],[597,594,603],[594,597,609],[602,603,576],[601,583,589],[573,601,598],[601,589,598],[610,552,579],[584,552,611],[582,579,590],[585,612,587],[587,592,586],[592,575,586],[599,553,551],[609,593,594],[606,613,578],[578,616,614],[616,615,614],[617,618,608],[619,578,577],[620,618,617],[615,620,614],[570,605,617],[605,614,617],[568,561,567],[561,562,567],[619,621,615],[620,617,614],[567,570,571],[562,570,567],[563,605,562],[566,571,556],[567,571,566],[613,604,602],[613,602,578],[554,555,599],[555,598,599],[581,588,583],[606,605,563],[572,571,569],[619,615,616],[592,580,575],[594,586,575],[560,603,604],[558,596,560],[622,558,559],[559,604,613],[560,604,559],[596,623,597],[618,621,608],[621,619,608],[621,618,620],[621,620,615],[559,613,512],[512,613,514],[613,606,514],[514,606,515],[606,563,515],[515,563,524],[563,564,524],[368,625,366],[625,624,366],[366,624,364],[624,626,364],[364,626,627],[626,628,627],[627,628,629],[628,630,629],[629,630,359],[630,631,359],[359,631,358],[406,379,548],[369,378,370],[378,373,370],[368,632,358],[631,625,358],[625,368,358],[359,360,629],[360,361,629],[629,361,627],[361,362,627],[627,362,364],[362,633,365],[362,363,633],[363,375,633],[633,375,367],[360,371,361],[370,371,360],[358,632,360],[365,633,367],[364,365,366],[372,549,634],[549,383,634],[373,548,372],[548,549,372],[378,392,373],[392,548,373],[377,389,378],[389,392,378],[375,388,377],[388,389,377],[376,384,375],[384,387,375],[634,383,376],[383,384,376],[462,463,508],[578,619,616],[530,536,528],[409,399,410],[510,461,438],[635,636,417],[637,640,638],[640,639,638],[641,643,642],[417,636,416],[641,645,643],[645,644,643],[646,649,647],[649,648,647],[421,651,650],[652,655,653],[655,654,653],[656,635,417],[657,641,642],[562,605,570],[424,419,434],[651,421,419],[434,419,420],[423,428,425],[651,419,658],[382,395,401],[375,387,388],[405,406,393],[392,393,406],[392,406,548],[435,542,545],[513,622,512],[622,559,512],[535,439,448],[527,519,526],[632,370,360],[369,370,632],[368,369,632],[374,634,363],[634,376,363],[371,372,374],[372,634,374],[658,419,424],[657,658,424],[641,424,422],[641,422,645],[422,425,645],[605,578,614],[459,521,444],[659,657,660],[657,662,658],[662,661,658],[662,663,648],[664,429,416],[636,665,416],[665,664,416],[666,669,667],[669,668,667],[425,429,670],[429,664,670],[428,429,425],[424,434,423],[416,429,418],[418,427,671],[417,418,671],[659,417,671],[670,664,672],[664,665,672],[670,672,673],[674,677,675],[677,676,675],[670,673,645],[425,670,645],[673,644,645],[641,657,424],[651,678,650],[678,663,650],[658,661,651],[661,678,651],[597,603,560],[591,579,592],[591,679,611],[612,679,587],[679,591,587],[597,623,680],[595,586,594],[681,586,595],[682,683,593],[683,595,593],[680,682,609],[682,593,609],[597,680,609],[552,610,611],[681,585,586],[683,681,595],[603,594,575],[590,553,588],[583,588,589],[430,428,436],[565,566,556],[608,607,569],[617,608,569],[580,574,575],[578,602,576],[414,404,395],[665,685,672],[685,684,672],[672,684,635],[684,686,635],[635,686,636],[686,687,636],[636,687,665],[687,685,665],[660,689,644],[689,688,644],[644,688,643],[688,690,643],[643,690,642],[690,691,642],[642,691,660],[691,689,660],[660,693,656],[693,692,656],[656,692,673],[692,694,673],[673,694,644],[694,695,644],[644,695,660],[695,693,660],[656,697,635],[697,696,635],[635,696,672],[696,698,672],[672,698,673],[698,699,673],[673,699,656],[699,697,656],[685,701,684],[701,700,684],[684,700,686],[700,702,686],[686,702,687],[702,703,687],[687,703,685],[703,701,685],[689,705,688],[705,704,688],[688,704,690],[704,706,690],[690,706,691],[706,707,691],[691,707,689],[707,705,689],[693,709,692],[709,708,692],[692,708,694],[708,710,694],[694,710,695],[710,711,695],[695,711,693],[711,709,693],[697,713,696],[713,712,696],[696,712,698],[712,714,698],[698,714,699],[714,715,699],[699,715,697],[715,713,697],[657,642,660],[662,648,649],[701,637,700],[637,638,700],[700,638,702],[638,639,702],[702,639,703],[639,640,703],[703,640,701],[640,637,701],[705,652,704],[652,653,704],[704,653,706],[653,654,706],[706,654,707],[654,655,707],[707,655,705],[655,652,705],[709,666,708],[666,667,708],[708,667,710],[667,668,710],[710,668,711],[668,669,711],[711,669,709],[669,666,709],[713,674,712],[674,675,712],[712,675,714],[675,676,714],[714,676,715],[676,677,715],[715,677,713],[677,674,713],[678,647,663],[647,648,663],[661,646,678],[646,647,678],[662,649,661],[649,646,661],[650,663,662],[657,659,662],[421,650,659],[421,671,427],[659,650,662],[659,656,417],[659,660,656],[460,475,518],[445,518,476],[479,467,480],[421,659,671],[610,591,611],[591,610,579],[553,590,552],[579,552,590],[484,450,449],[485,450,484],[572,573,598],[600,601,607],[569,607,573],[577,600,619],[608,619,600],[571,572,556],[617,569,570],[716,717,719],[717,718,719],[719,718,721],[718,720,721],[722,723,724],[727,726,729],[726,728,729],[725,716,721],[716,719,721],[730,731,732],[733,734,735],[736,735,734],[737,736,723],[736,734,723],[718,717,729],[717,727,729],[729,720,718],[722,733,731],[733,724,734],[724,723,734],[732,738,730],[725,733,726],[733,735,726],[728,726,739],[726,735,739],[728,730,738],[732,731,733],[730,728,739],[733,725,721],[724,733,722],[733,721,732],[721,738,732],[737,722,741],[722,740,741],[722,731,740],[731,730,740],[730,742,740],[730,739,742],[739,743,742],[739,736,743],[736,744,743],[736,737,744],[737,741,744],[745,740,746],[740,742,746],[742,747,746],[742,743,747],[743,748,747],[743,744,748],[744,749,748],[744,741,749],[741,750,749],[751,745,752],[745,746,752],[746,747,752],[747,753,752],[747,748,753],[748,754,753],[748,749,754],[749,755,754],[749,750,755],[750,756,755],[756,757,758],[751,752,757],[752,759,757],[752,753,759],[753,760,759],[753,754,760],[754,761,760],[754,755,761],[755,762,761],[755,756,762],[756,758,762],[722,737,723],[739,735,736],[756,751,757],[728,738,729],[738,720,729],[721,720,738],[750,745,751],[741,745,750],[741,740,745],[750,751,756],[763,766,764],[766,765,764],[766,768,765],[768,767,765],[769,771,770],[774,776,773],[776,775,773],[772,768,763],[768,766,763],[777,779,778],[780,782,781],[783,781,782],[784,770,783],[770,781,783],[765,776,764],[776,774,764],[776,765,767],[769,778,780],[780,781,771],[781,770,771],[779,777,785],[772,773,780],[773,782,780],[775,786,773],[786,782,773],[775,785,777],[779,780,778],[777,786,775],[780,768,772],[771,769,780],[780,779,768],[768,779,785],[784,788,769],[788,787,769],[769,787,778],[778,787,777],[787,789,777],[777,789,786],[789,790,786],[786,790,783],[790,791,783],[783,791,784],[791,788,784],[792,793,787],[787,793,789],[793,794,789],[789,794,790],[794,795,790],[790,795,791],[795,796,791],[791,796,788],[796,797,788],[798,799,792],[799,793,792],[793,799,794],[799,800,794],[794,800,795],[800,801,795],[795,801,796],[801,802,796],[796,802,797],[802,803,797],[803,805,804],[798,804,799],[804,806,799],[799,806,800],[806,807,800],[800,807,801],[807,808,801],[801,808,802],[808,809,802],[802,809,803],[809,805,803],[769,770,784],[786,783,782],[803,804,798],[775,776,785],[776,767,785],[768,785,767],[797,798,792],[788,797,792],[788,792,787],[797,803,798],[774,763,764],[774,772,763],[774,773,772],[717,716,727],[727,716,725],[727,725,726]],et=function(e) {
      
      Object(l.a)(n,e);
      var t=Object(u.a)(n);
      function n(e) {
        
        var r;
        Object(o.a)(this,n),r=t.call(this,e);
        var a=new E.b,i=Qe.map((function(e) {
          
          return[e[0]-.5,e[1]-.5,e[2]-.5]
        }
        )),s=i.map((function() {
          
          return[.6,.6,.6]
        }
        ));
        a.setIndex(Ke.flat()),a.setAttribute("position",new E.f(i.flat(),3)),a.setAttribute("color",new E.f(s.flat(),3)),a.computeVertexNormals();
        var c=new E.h( {
          
          color:11184810
        }
        );
        return c.vertexColors=!0,r.mesh=new E.g(a,c),r.mesh.scale.set(1,1,1),e.controls.scene.add(r.mesh),r
      }
      return Object(c.a)(n,[ {
        
        key:"render",value:function() {
          
          return null
        }
        
      }
      ]),n
    }
    (r.Component);
    function tt(e,t) {
      
      var n=-1/ 0,r=1/ 0,a=-1/ 0,i=1/ 0;
      e.nodes.forEach((function(e) {
        
        e[2]<r&&(r=e[2]),e[2]>n&&(n=e[2]),e[1]<i&&(i=e[1]),e[1]>a&&(a=e[1])
      }
      ));
      var s=n-r,o=a-i;
      return window.mesh=t,window.plushie=e,o>s?t.rotation.set(0,Math.PI,0):t.rotation.set(Math.PI/ 2,Math.PI,0),function(e,t) {
        
        var n=e.size/ 180/ s;
        t.scale.set(n,n,n),t.position.z=.08+e.size/ 180/ s*o/ 2,t.position.y=.4-n/ 2
      }
      
    }
    var nt,rt=2048;
    function at(e,t,n) {
      
      var r=function() {
        
        var e=document.createElement("canvas");
        return e.setAttribute("width",rt),e.setAttribute("height",rt), {
          
          canvas:e,ctx:e.getContext("2d")
        }
        
      }
      (),a=r.canvas,i=r.ctx,s=new E.n(a);
      return t.material.map=s,at.clearMeasure(),function(e,t,n) {
        
        if(o("clearRect",0,0,rt,rt),e.marking.forEach((function(e) {
          
          e.instances.forEach((function(t) {
            
            var n=e.width*t.scale*rt,r=e.height*t.scale*rt,a=t.x*rt,s=t.y*rt;
            o("save"),o("translate",a,s),t.mirror&&o("scale",-1,1),o("rotate",t.rotation),i.drawImage(e.node,-n/ 2,-r/ 2,n,r),o("restore")
          }
          ))
        }
        )),nt) {
          
          var r=nt,a=Object(A.a)(r,2),c=a[0],l=a[1];
          i.strokeStyle="black",i.lineWidth=2;
          var u=c.x*rt,h=l.x*rt,d=(1-c.y)*rt,p=(1-l.y)*rt,f=h-u,j=p-d,m=Math.sqrt(Math.pow(f,2)+Math.pow(j,2)),b=10*(j/ m),v=10*-(f/ m);
          i.beginPath(),i.moveTo(u,d),i.lineTo(h,p),i.stroke(),i.beginPath(),i.moveTo(u-b,d-v),i.lineTo(u+b,d+v),i.stroke(),i.beginPath(),i.moveTo(h-b,p-v),i.lineTo(h+b,p+v),i.stroke();
          var g=(Math.sqrt(Math.pow(l.x-c.x,2)+Math.pow(l.y-c.y,2))*He(e)).toFixed(2)+"cm";
          i.font=function(e) {
            
            if(e<100) return"14px serif";
            if(e<250) return"23px serif";
            if(e<400) return"35px serif";
            if(e<600) return"50px serif"
          }
          (m);
          var x=i.measureText(g);
          x.width<m&&(o("save"),o("translate",u,d),o("rotate",Math.atan2(j,f)),i.fillText(g,m/ 2-x.width/ 2,-4),o("restore"))
        }
        s.needsUpdate=!0,n.renderer.render(n.scene,n.camera)
      }
      ;
      function o(e) {
        
        for(var t=arguments.length,n=new Array(t>1?t-1:0),r=1;
        r<t;
        r++) n[r-1]=arguments[r];
        i[e].apply(i,n)
      }
      
    }
    at.clearMeasure=function() {
      
      nt=void 0
    }
    ,at.setMeasure=function(e,t) {
      
      nt=[e,t]
    }
    ;
    var it=function(e) {
      
      Object(l.a)(n,e);
      var t=Object(u.a)(n);
      function n() {
        
        var e;
        Object(o.a)(this,n);
        for(var r=arguments.length,a=new Array(r),i=0;
        i<r;
        i++) a[i]=arguments[i];
        return(e=t.call.apply(t,[this].concat(a))).click=function(t) {
          
          var n=e.props,r=n.plushie,a=n.measurePhase,i=n.setPoint0,s=n.setPoint1;
          if(t) {
            
            var o=r.pattern.find((function(e) {
              
              return-1!==e.faces.indexOf(t.faceIndex)
            }
            ));
            1===a?i(t.uv,o):2===a&&(e.props.patternPieceIdx0===o?at.setMeasure(e.props.point0,t.uv):at.clearMeasure(),s(t.uv,o))
          }
          
        }
        ,e.hover=Ze()((function(t) {
          
          if(2===e.props.measurePhase) {
            
            var n=e.props.plushie.pattern.find((function(e) {
              
              return-1!==e.faces.indexOf(t.faceIndex)
            }
            ));
            e.props.patternPieceIdx0===n?at.setMeasure(e.props.point0,t.uv):at.clearMeasure(),e.props.setIntermediatePoint1(t.uv,n)
          }
          
        }
        ),30),e.unhover=Ze()((function() {
          
          2===e.props.measurePhase&&(e.props.setIntermediatePoint1( {
            
            x:0,y:0
          }
          ),at.clearMeasure())
        }
        ),30),e
      }
      return Object(c.a)(n,[ {
        
        key:"componentDidMount",value:function() {
          
          at.clearMeasure()
        }
        
      }
      , {
        
        key:"render",value:function() {
          
          return Object(T.jsxs)("div", {
            
            style: {
              
              width:"100%",height:"100%"
            }
            ,children:[Object(T.jsxs)(U, {
              
              children:[Object(T.jsx)(L, {
                
                
              }
              ),Object(T.jsx)(D, {
                
                
              }
              ),Object(T.jsx)(F, {
                
                plushie:this.props.plushie,modules:[B( {
                  
                  click:this.click,hover:this.hover,unhover:this.unhover
                }
                ),V,at,tt]
              }
              ),Object(T.jsx)(et, {
                
                plushie:this.props.plushie
              }
              ),Object(T.jsx)(_, {
                
                
              }
              )]
            }
            ),Object(T.jsx)("div", {
              
              style: {
                
                position:"absolute",bottom:"0",right:"0"
              }
              ,children:Object(T.jsx)(v.a, {
                
                children:"Human size is 180cm."
              }
              )
            }
            )]
          }
          )
        }
        
      }
      ]),n
    }
    (r.Component);
    function st(e) {
      
      var t=e.plushie,n=e.updatePlushie,a=Object(r.useState)(1),i=Object(A.a)(a,2),s=i[0],o=i[1],c=Object(r.useState)(),l=Object(A.a)(c,2),u=l[0],h=l[1],d=Object(r.useState)(),p=Object(A.a)(d,2),f=p[0],j=p[1],m=Object(r.useState)(),b=Object(A.a)(m,2),g=b[0],x=b[1],O=Object(r.useState)(),y=Object(A.a)(O,2),w=y[0],C=y[1];
      return Object(T.jsxs)("div", {
        
        className:"plushie-content",children:[Object(T.jsx)(v.a, {
          
          attached:!0,className:"plushie-info",children:Object(T.jsx)(Ge, {
            
            plushie:t,updatePlushie:n,measurePhase:s,resetMeasure:function() {
              
              at.clearMeasure(),o(1),h(),j(),x(),C()
            }
            ,point0:u,point1:f,invalidMeasure:g!==w
          }
          )
        }
        ),Object(T.jsx)("div", {
          
          className:"plushie-render",children:Object(T.jsx)(it, {
            
            plushie:t,measurePhase:s,patternPieceIdx0:g,point0:u,setPoint0:function(e,t) {
              
              h(e),j(e),x(t),C(t),o(2)
            }
            ,point1:f,setPoint1:function(e,t) {
              
              j(e),C(t),o(3)
            }
            ,setIntermediatePoint1:function(e,t) {
              
              j(e),C(t)
            }
            
          }
          )
        }
        )]
      }
      )
    }
    var ot=n(244),ct=n.p+"static/media/patternIllustration.53e15f4b.svg",lt=n.p+"static/media/thankYou.3408d610.svg",ut= {
      
      A3:[29.5,41.8],A4:[20.8,29.5],letter:[21.4,27.7],legal:[21.4,35.4]
    }
    ,ht=(n(210),Object.keys(ut).map((function(e) {
      
      return {
        
        text:e,value:e
      }
      
    }
    ))),dt=function(e) {
      
      Object(l.a)(n,e);
      var t=Object(u.a)(n);
      function n() {
        
        var e;
        Object(o.a)(this,n);
        for(var r=arguments.length,a=new Array(r),i=0;
        i<r;
        i++) a[i]=arguments[i];
        return(e=t.call.apply(t,[this].concat(a))).state= {
          
          preparePrint:!1,supported:null
        }
        ,e.handlePageSizeChange=function(t,n) {
          
          e.props.updatePageSize(n.value)
        }
        ,e.printPattern=function() {
          
          e.props.pdf&&window.print()
        }
        ,e
      }
      return Object(c.a)(n,[ {
        
        key:"render",value:function() {
          
          var e=this;
          return Object(T.jsxs)("div", {
            
            className:"pattern-info-container",children:[Object(T.jsx)(w.a, {
              
              as:"h1",children:"Print"
            }
            ),Object(T.jsx)(We.a, {
              
              children:Object(T.jsxs)(We.a.Field, {
                
                children:[Object(T.jsx)("label", {
                  
                  children:"Page Size"
                }
                ),Object(T.jsx)(ot.a, {
                  
                  placeholder:"Select Page Size",fluid:!0,selection:!0,options:ht,defaultValue:this.props.pageSize,onChange:this.handlePageSizeChange
                }
                )]
              }
              )
            }
            ),Object(T.jsxs)(O.a, {
              
              style: {
                
                marginTop:".5em"
              }
              ,fluid:!0,basic:!this.props.pdf,disabled:!this.props.pdf,loading:!this.props.pdf,color:"violet",onClick:function() {
                
                return e.setState( {
                  
                  preparePrint:!0,supported:null
                }
                )
              }
              ,children:[Object(T.jsx)(y.a, {
                
                name:"print"
              }
              )," Print Pattern"]
            }
            ),Object(T.jsx)("div", {
              
              className:"bottom-button-container",children:Object(T.jsxs)("center", {
                
                children:[Object(T.jsx)("p", {
                  
                  children:"Thank you for using Plushify!"
                }
                ),Object(T.jsx)("div", {
                  
                  children:Object(T.jsxs)(O.a.Group, {
                    
                    children:[Object(T.jsx)("a", {
                      
                      href:"https://www.paypal.com/cgi-bin/webscr?amount=3.00&business=mail%40plushify.net&cmd=_donations&currency_code=EUR&item_name=Plushify",target:"_blank",rel:"noreferrer",children:Object(T.jsx)(O.a, {
                        
                        color:"violet",children:"Give 3\u20ac"
                      }
                      )
                    }
                    ),Object(T.jsx)(O.a.Or, {
                      
                      
                    }
                    ),Object(T.jsx)("a", {
                      
                      href:"https://www.paypal.com/cgi-bin/webscr?amount=6.00&business=mail%40plushify.net&cmd=_donations&currency_code=EUR&item_name=Plushify",target:"_blank",rel:"noreferrer",children:Object(T.jsx)(O.a, {
                        
                        color:"violet",children:"6\u20ac"
                      }
                      )
                    }
                    ),Object(T.jsx)(O.a.Or, {
                      
                      
                    }
                    ),Object(T.jsx)("a", {
                      
                      href:"https://www.paypal.com/cgi-bin/webscr?amount=9.00&business=mail%40plushify.net&cmd=_donations&currency_code=EUR&item_name=Plushify",target:"_blank",rel:"noreferrer",children:Object(T.jsx)(O.a, {
                        
                        color:"violet",children:"9\u20ac"
                      }
                      )
                    }
                    ),Object(T.jsx)(O.a.Or, {
                      
                      
                    }
                    ),Object(T.jsx)("a", {
                      
                      href:"https://www.paypal.com/cgi-bin/webscr?business=mail%40plushify.net&cmd=_donations&currency_code=EUR&item_name=Plushify",target:"_blank",rel:"noreferrer",children:Object(T.jsx)(O.a, {
                        
                        color:"violet",children:"+"
                      }
                      )
                    }
                    )]
                  }
                  )
                }
                )]
              }
              )
            }
            ),Object(T.jsxs)(N.a, {
              
              className:"Print-InfoBox-Modal",open:this.state.preparePrint,onClose:function() {
                
                e.setState( {
                  
                  preparePrint:!1
                }
                )
              }
              ,children:[Object(T.jsx)(N.a.Header, {
                
                children:"While we prepare the Print"
              }
              ),Object(T.jsxs)(N.a.Content, {
                
                children:[Object(T.jsx)("img", {
                  
                  src:!0===this.state.supported?lt:ct,alt:""
                }
                ),Object(T.jsxs)(N.a.Description, {
                  
                  children:[null===this.state.supported&&Object(T.jsxs)(T.Fragment, {
                    
                    children:[Object(T.jsx)(w.a, {
                      
                      children:"Support Plushify!"
                    }
                    ),Object(T.jsx)("p", {
                      
                      children:"I make Plushify available for free, but it's not free for me to make. I love doing it, but I still have to pay for the domain and the server."
                    }
                    ),Object(T.jsx)("p", {
                      
                      children:"Plushify does not have ads and does not collect your data. I plan to keep it that way, but to do that I need your support."
                    }
                    ),Object(T.jsx)("div", {
                      
                      className:"popularChoice-hint",children:Object(T.jsx)("span", {
                        
                        children:"Popular Choice"
                      }
                      )
                    }
                    ),Object(T.jsx)("div", {
                      
                      children:Object(T.jsxs)(O.a.Group, {
                        
                        children:[Object(T.jsx)("a", {
                          
                          href:"https://www.paypal.com/cgi-bin/webscr?amount=3.00&business=mail%40plushify.net&cmd=_donations&currency_code=EUR&item_name=Plushify",target:"_blank",rel:"noreferrer",onClick:function() {
                            
                            return window.setTimeout((function() {
                              
                              return e.setState( {
                                
                                supported:!0
                              }
                              )
                            }
                            ),200)
                          }
                          ,children:Object(T.jsx)(O.a, {
                            
                            color:"violet",children:"Give 3\u20ac"
                          }
                          )
                        }
                        ),Object(T.jsx)(O.a.Or, {
                          
                          
                        }
                        ),Object(T.jsx)("a", {
                          
                          href:"https://www.paypal.com/cgi-bin/webscr?amount=6.00&business=mail%40plushify.net&cmd=_donations&currency_code=EUR&item_name=Plushify",target:"_blank",rel:"noreferrer",onClick:function() {
                            
                            return window.setTimeout((function() {
                              
                              return e.setState( {
                                
                                supported:!0
                              }
                              )
                            }
                            ),200)
                          }
                          ,children:Object(T.jsx)(O.a, {
                            
                            color:"violet",children:"6\u20ac"
                          }
                          )
                        }
                        ),Object(T.jsx)(O.a.Or, {
                          
                          
                        }
                        ),Object(T.jsx)("a", {
                          
                          href:"https://www.paypal.com/cgi-bin/webscr?amount=9.00&business=mail%40plushify.net&cmd=_donations&currency_code=EUR&item_name=Plushify",target:"_blank",rel:"noreferrer",onClick:function() {
                            
                            return window.setTimeout((function() {
                              
                              return e.setState( {
                                
                                supported:!0
                              }
                              )
                            }
                            ),200)
                          }
                          ,children:Object(T.jsx)(O.a, {
                            
                            color:"violet",children:"9\u20ac"
                          }
                          )
                        }
                        ),Object(T.jsx)(O.a.Or, {
                          
                          
                        }
                        ),Object(T.jsx)("a", {
                          
                          href:"https://www.paypal.com/cgi-bin/webscr?business=mail%40plushify.net&cmd=_donations&currency_code=EUR&item_name=Plushify",target:"_blank",rel:"noreferrer",onClick:function() {
                            
                            return window.setTimeout((function() {
                              
                              return e.setState( {
                                
                                supported:!0
                              }
                              )
                            }
                            ),200)
                          }
                          ,children:Object(T.jsx)(O.a, {
                            
                            color:"violet",children:"+"
                          }
                          )
                        }
                        )]
                      }
                      )
                    }
                    ),Object(T.jsx)("p", {
                      
                      children:Object(T.jsx)("button", {
                        
                        className:"no-support",onClick:function() {
                          
                          return e.setState( {
                            
                            supported:!1
                          }
                          )
                        }
                        ,children:"I do not want to support Plushify"
                      }
                      )
                    }
                    )]
                  }
                  ),!1===this.state.supported&&Object(T.jsxs)(T.Fragment, {
                    
                    children:[Object(T.jsx)(w.a, {
                      
                      children:"That's okay"
                    }
                    ),Object(T.jsx)("p", {
                      
                      children:"If you like Plushify, you can also support it by recommending it to your friends or giving a shoutout when sharing your plushies on social media!"
                    }
                    ),Object(T.jsxs)("center", {
                      
                      children:[Object(T.jsx)("p", {
                        
                        children:Object(T.jsx)("b", {
                          
                          children:"Your pattern is now ready for print!"
                        }
                        )
                      }
                      ),Object(T.jsxs)(O.a, {
                        
                        style: {
                          
                          marginTop:".5em"
                        }
                        ,basic:!this.props.pdf,disabled:!this.props.pdf,loading:!this.props.pdf,color:"violet",onClick:function() {
                          
                          e.setState( {
                            
                            preparePrint:!1,supported:null
                          }
                          ),window.setTimeout((function() {
                            
                            window.print()
                          }
                          ),50)
                        }
                        ,children:[Object(T.jsx)(y.a, {
                          
                          name:"print"
                        }
                        )," Print Pattern"]
                      }
                      )]
                    }
                    )]
                  }
                  ),!0===this.state.supported&&Object(T.jsx)(T.Fragment, {
                    
                    children:Object(T.jsxs)("center", {
                      
                      children:[Object(T.jsx)(w.a, {
                        
                        children:"Thank you!"
                      }
                      ),Object(T.jsx)("p", {
                        
                        style: {
                          
                          marginBottom:"50px"
                        }
                        ,children:"Your support really makes a difference \u2764\ufe0f"
                      }
                      ),Object(T.jsx)("p", {
                        
                        children:Object(T.jsx)("b", {
                          
                          children:"Your pattern is now ready for print!"
                        }
                        )
                      }
                      ),Object(T.jsxs)(O.a, {
                        
                        style: {
                          
                          marginTop:".5em"
                        }
                        ,basic:!this.props.pdf,disabled:!this.props.pdf,loading:!this.props.pdf,color:"violet",onClick:function() {
                          
                          e.setState( {
                            
                            preparePrint:!1,supported:null
                          }
                          ),window.setTimeout((function() {
                            
                            window.print()
                          }
                          ),50)
                        }
                        ,children:[Object(T.jsx)(y.a, {
                          
                          name:"print"
                        }
                        )," Print Pattern"]
                      }
                      )]
                    }
                    )
                  }
                  )]
                }
                )]
              }
              )]
            }
            )]
          }
          )
        }
        
      }
      ]),n
    }
    (r.Component),pt=n(246),ft=n(81),jt=n.n(ft),mt=.8,bt=.8;
    function vt(e,t) {
      
      var n=He(e),r= {
        
        label:t,width:ut[t][0],height:ut[t][1]
      }
      ,a=(e.settings.seamAllowance||0)/ 10;
      return {
        
        pages:function(e,t,n) {
          
          return function(e) {
            
            return e.sort((function(e,t) {
              
              return Math.max.apply(Math,Object(S.a)(t.edge.flat().map((function(e) {
                
                return e.coordinates[1]
              }
              ))))-Math.max.apply(Math,Object(S.a)(e.edge.flat().map((function(e) {
                
                return e.coordinates[1]
              }
              ))))
            }
            ))
          }
          (e).reduce((function(e,r) {
            
            var a=e.availableSpaces,i=e.pages,s=e.edgeCounter,o=function(e,t,n) {
              
              var r=Math.max.apply(Math,Object(S.a)(t.flat().map((function(e) {
                
                return e.coordinates[0]
              }
              ))))+2*n,a=Math.max.apply(Math,Object(S.a)(t.flat().map((function(e) {
                
                return e.coordinates[1]
              }
              ))))+2*n;
              return e.filter((function(e) {
                
                return e.size[0]>=r&&e.size[1]>=a
              }
              ))[0]
            }
            (a,r.edge,n);
            if(o) a.splice.apply(a,[a.indexOf(o),1].concat(Object(S.a)(function(e,t,n) {
              
              var r=t.edge,a=Math.max.apply(Math,Object(S.a)(r.flat().map((function(e) {
                
                return e.coordinates[0]
              }
              ))))+2*n,i=Math.max.apply(Math,Object(S.a)(r.flat().map((function(e) {
                
                return e.coordinates[1]
              }
              ))))+2*n;
              return e.page.pieces.push( {
                
                piece:t,offset:e.offset
              }
              ),yt(e,[a,i])
            }
            (o,r,n))));
            else {
              
              var c=function(e,t,n,r,a) {
                
                for(var i=e.edge,s=Math.max.apply(Math,Object(S.a)(i.flat().map((function(e) {
                  
                  return e.coordinates[0]
                }
                ))))+2*a,o=Math.ceil(s/ n.width),c=Math.max.apply(Math,Object(S.a)(i.flat().map((function(e) {
                  
                  return e.coordinates[1]
                }
                ))))+2*a,l=Math.ceil(c/ n.height),u=[],h=0;
                h<o;
                h++) for(var d=0;
                d<l;
                d++) {
                  
                  var p= {
                    
                    pieces:[ {
                      
                      piece:e,offset:[-h*n.width,-d*n.height]
                    }
                    ],neighbors:Ot(r,o,l,h,d)
                  }
                  ;
                  t.push(p);
                  var f=Math.max(n.width-(s-h*n.width),0),j=Math.max(n.height-(c-d*n.height),0);
                  u.push.apply(u,Object(S.a)(yt( {
                    
                    offset:[0,0],size:[n.width,n.height],page:p
                  }
                  ,[n.width-f,n.height-j])))
                }
                return {
                  
                  spaces:u,counter:r+((o-1)*l+(l-1)*o)
                }
                
              }
              (r,i,t,s,n),l=c.spaces,u=c.counter;
              a.push.apply(a,Object(S.a)(l)),s=u
            }
            return {
              
              availableSpaces:a,pages:i,edgeCounter:s
            }
            
          }
          ), {
            
            availableSpaces:[],pages:[],edgeCounter:1
          }
          ).pages
        }
        (e.pattern.filter((function(e) {
          
          return"undefined"===typeof e.linkedWith
        }
        )).map((function(t) {
          
          return _e(t,e.faces,e.patternCoordinates)
        }
        )).filter((function(e) {
          
          return e.edge.length
        }
        )).map((function(e) {
          
          return function(e) {
            
            var t=e.edge,n=Math.min.apply(Math,Object(S.a)(t.flat().map((function(e) {
              
              return e.coordinates[0]
            }
            )))),r=Math.min.apply(Math,Object(S.a)(t.flat().map((function(e) {
              
              return e.coordinates[1]
            }
            ))));
            return e.edge=e.edge.map((function(e) {
              
              return e.map((function(e) {
                
                return Object(z.a)(Object(z.a)( {
                  
                  
                }
                ,e), {
                  
                  
                }
                , {
                  
                  coordinates:[e.coordinates[0]-n,e.coordinates[1]-r]
                }
                )
              }
              ))
            }
            )),e
          }
          (e)
        }
        )).map((function(e) {
          
          return function(e) {
            
            var t=e.edge,n=Math.max.apply(Math,Object(S.a)(t.flat().map((function(e) {
              
              return e.coordinates[0]
            }
            )))),r=Math.max.apply(Math,Object(S.a)(t.flat().map((function(e) {
              
              return e.coordinates[1]
            }
            ))));
            n>r&&(e.edge=e.edge.map((function(e) {
              
              return e.map((function(e) {
                
                return Object(z.a)(Object(z.a)( {
                  
                  
                }
                ,e), {
                  
                  
                }
                , {
                  
                  coordinates:[-e.coordinates[1]+r,e.coordinates[0]]
                }
                )
              }
              ))
            }
            )),e.rotated=!0);
            return e
          }
          (e)
        }
        )).map((function(e) {
          
          return function(e,t) {
            
            return e.edge=e.edge.map((function(e) {
              
              return e.map((function(e) {
                
                return Object(z.a)(Object(z.a)( {
                  
                  
                }
                ,e), {
                  
                  
                }
                , {
                  
                  coordinates:[e.coordinates[0]*t,e.coordinates[1]*t]
                }
                )
              }
              ))
            }
            )),e
          }
          (e,n)
        }
        )).map((function(e) {
          
          return function(e,t) {
            
            return e.largestRect=Object(pt.a)(e.edge[0].map((function(e) {
              
              return e.coordinates.map((function(e) {
                
                return e+t
              }
              ))
            }
            ))),e
          }
          (e,a)
        }
        )).map((function(e) {
          
          return function(e,t) {
            
            var n=e.edge.map((function(e) {
              
              return e.map((function(e) {
                
                var n=e.coordinates;
                return {
                  
                  X:n[0]+t,Y:n[1]+t
                }
                
              }
              ))
            }
            )),r=gt(n),a=r;
            if(t) {
              
              var i=1e3;
              jt.a.JS.ScaleUpPaths(n,i);
              var s=new jt.a.ClipperOffset,o=new jt.a.Paths;
              s.Clear(),s.AddPaths(n,jt.a.JoinType.jtRound,jt.a.EndType.etClosedPolygon),s.MiterLimit=2,s.ArcTolerance=.25,s.Execute(o,t*i),jt.a.JS.ScaleDownPaths(o,i),a=gt(o)
            }
            return e.outline=a,e.svgPath=r,e
          }
          (e,a)
        }
        )), {
          
          width:r.width-2*mt,height:r.height-2*bt
        }
        ,a),size:r,plushie:e,getConnectedPatterns:xt(e.faces,e.pattern)
      }
      
    }
    function gt(e,t) {
      
      var n,r,a="";
      for(t||(t=1),n=0;
      n<e.length;
      n++) {
        
        for(r=0;
        r<e[n].length;
        r++) a+=r?"L":"M",a+=e[n][r].X/ t+", "+e[n][r].Y/ t;
        a+="Z"
      }
      return""===a&&(a="M0,0"),a
    }
    function xt(e,t) {
      
      var n=[];
      e.forEach((function(e,t) {
        
        n[e.patternCoordinateIdx[0]]=t,n[e.patternCoordinateIdx[1]]=t,n[e.patternCoordinateIdx[2]]=t
      }
      ));
      var r=[];
      e.forEach((function(e,t) {
        
        r[e.nodes[0]]=r[e.nodes[0]]||[],r[e.nodes[1]]=r[e.nodes[1]]||[],r[e.nodes[2]]=r[e.nodes[2]]||[],r[e.nodes[0]].push(t),r[e.nodes[1]].push(t),r[e.nodes[2]].push(t)
      }
      ));
      var a=[];
      return t.forEach((function(e,t) {
        
        var n="undefined"!==typeof e.linkedWith?e.linkedWith:t;
        e.faces.forEach((function(e) {
          
          a[e]=n
        }
        ))
      }
      )),function(t) {
        
        var i=e[n[t]],s=i.nodes[i.patternCoordinateIdx.indexOf(t)],o=r[s].map((function(e) {
          
          return a[e]
        }
        ));
        return Object(S.a)(new Set(o))
      }
      
    }
    function Ot(e,t,n,r,a) {
      
      var i=(n-1)*t,s=r*(n-1);
      return {
        
        top:a>0?e+s+(a-1):void 0,bottom:a<n-1?e+s+a:void 0,left:r>0?e+i+(r-1)*(n-1)+a:void 0,right:r<t-1?e+i+s+a:void 0
      }
      
    }
    function yt(e,t) {
      
      return(e.size[0]-t[0])*t[1]<(e.size[1]-t[1])*t[0]?[ {
        
        offset:[e.offset[0]+t[0],e.offset[1]],size:[e.size[0]-t[0],t[1]],page:e.page
      }
      , {
        
        offset:[e.offset[0],e.offset[1]+t[1]],size:[e.size[0],e.size[1]-t[1]],page:e.page
      }
      ]:[ {
        
        offset:[e.offset[0]+t[0],e.offset[1]],size:[e.size[0]-t[0],e.size[1]],page:e.page
      }
      , {
        
        offset:[e.offset[0],e.offset[1]+t[1]],size:[t[0],e.size[1]-t[1]],page:e.page
      }
      ]
    }
    n(211);
    var wt=.8,Ct=.8;
    function kt(e) {
      
      var t=e.content,n=e.size,r=e.plushie,i=e.getConnectedPatterns;
      return Object(T.jsxs)("svg", {
        
        className:"PagePreview",style: {
          
          "--printWidth":n.width+"cm","--printHeight":n.height+"cm"
        }
        ,viewBox:"0 0 ".concat(n.width," ").concat(n.height),preserveAspectRatio:"xMidYMid meet",onClick:function(e) {
          
          var t=e.target.closest(".PagePreview");
          if(t) {
            
            var n=t.cloneNode(!0),r=document.createElement("div");
            r.classList.add("PagePreview","lightbox");
            var a=t.getBoundingClientRect();
            r.style.top=a.top+"px",r.style.bottom="calc(100vh - "+a.bottom+"px)",r.style.left=a.left+"px",r.style.right="calc(100vw - "+a.right+"px)",r.style.backgroundColor="rgba(0, 0, 0, 0)",r.style.padding="0",r.appendChild(n),document.body.appendChild(r),setTimeout((function() {
              
              r.style.top="0",r.style.bottom="0",r.style.left="0",r.style.right="0",r.style.backgroundColor="rgba(0, 0, 0, 0.8)",r.style.padding="10px"
            }
            ),50),document.body.addEventListener("click",(function() {
              
              r.style.top=a.top+"px",r.style.bottom="calc(100vh - "+a.bottom+"px)",r.style.left=a.left+"px",r.style.right="calc(100vw - "+a.right+"px)",r.style.backgroundColor="rgba(0, 0, 0, 0)",r.style.padding="0",setTimeout((function() {
                
                document.body.removeChild(r)
              }
              ),500)
            }
            ), {
              
              capture:!0,once:!0
            }
            )
          }
          
        }
        ,children:[t.pieces.map((function(e,t) {
          
          var n,s=e.piece,o=e.offset,c=[o[0]+wt,o[1]+Ct],l=(null===(n=s.largestRect)||void 0===n?void 0:n.height)>1;
          return Object(T.jsxs)(a.a.Fragment, {
            
            children:[Mt(s,c,r,i),It(s,c,r),Pt(s,c,r),s.largestRect&&Object(T.jsx)(St, {
              
              piece:s,offset:c,moveUp:l
            }
            ),l&&Object(T.jsx)(zt, {
              
              piece:s,offset:c
            }
            )]
          }
          ,t)
        }
        )),t.neighbors.top&&Object(T.jsxs)(T.Fragment, {
          
          children:[Object(T.jsx)("line", {
            
            x1:wt,y1:Ct,x2:n.width-wt,y2:Ct,className:"print-neighbor-line",stroke:"#000",strokeWidth:"0.03"
          }
          ),Object(T.jsx)("text", {
            
            x:n.width/ 2,y:1.5*Ct,textAnchor:"middle",fontSize:"2",fill:"transparent",stroke:"#000",strokeWidth:"0.06",transform:"rotate(180)","transform-origin":"".concat(n.width/ 2," ").concat(1.5*Ct),children:t.neighbors.top.toString(36)
          }
          )]
        }
        ),t.neighbors.bottom&&Object(T.jsxs)(T.Fragment, {
          
          children:[Object(T.jsx)("line", {
            
            x1:wt,y1:n.height-Ct,x2:n.width-wt,y2:n.height-Ct,className:"print-neighbor-line",stroke:"#000",strokeWidth:"0.03"
          }
          ),Object(T.jsx)("text", {
            
            x:n.width/ 2,y:n.height-1.5*Ct,textAnchor:"middle",fontSize:"2",fill:"transparent",stroke:"#000",strokeWidth:"0.06",children:t.neighbors.bottom.toString(36)
          }
          )]
        }
        ),t.neighbors.left&&Object(T.jsxs)(T.Fragment, {
          
          children:[Object(T.jsx)("line", {
            
            x1:wt,y1:Ct,x2:wt,y2:n.height-Ct,className:"print-neighbor-line",stroke:"#000",strokeWidth:"0.03"
          }
          ),Object(T.jsx)("text", {
            
            x:1.5*wt,y:n.height/ 2,textAnchor:"middle",fontSize:"2",fill:"transparent",stroke:"#000",strokeWidth:"0.06",transform:"rotate(90)","transform-origin":"".concat(1.5*wt," ").concat(n.height/ 2),children:t.neighbors.left.toString(36)
          }
          )]
        }
        ),t.neighbors.right&&Object(T.jsxs)(T.Fragment, {
          
          children:[Object(T.jsx)("line", {
            
            x1:n.width-wt,y1:Ct,x2:n.width-wt,y2:n.height-Ct,className:"print-neighbor-line",stroke:"#000",strokeWidth:"0.03"
          }
          ),Object(T.jsx)("text", {
            
            x:n.width-1.5*wt,y:n.height/ 2,textAnchor:"middle",fontSize:"2",fill:"transparent",stroke:"#000",strokeWidth:"0.06",transform:"rotate(-90)","transform-origin":"".concat(n.width-1.5*wt," ").concat(n.height/ 2),children:t.neighbors.right.toString(36)
          }
          )]
        }
        )]
      }
      )
    }
    function Mt(e,t,n,r) {
      
      var a=(n.settings.seamAllowance||0)/ 10,i=[];
      return e.edge.forEach((function(s) {
        
        var o=s.map((function(e) {
          
          var t=e.originalIdx;
          return r(t)
        }
        )),c=o.findIndex((function(e,t) {
          
          return e.some((function(e) {
            
            return-1===o[(t+1)%s.length].indexOf(e)||-1===o[(t-1+s.length)%s.length].indexOf(e)
          }
          ))
        }
        ));
        -1===c&&(c=0);
        for(var l=[],u=function(r) {
          
          var c=o[r%s.length],u=o[(r+1)%s.length],h=o[(r-1+s.length)%s.length];
          if(c.some((function(e) {
            
            return-1===u.indexOf(e)||-1===h.indexOf(e)
          }
          ))) {
            
            var d=s[r%s.length].coordinates,p=t[0]+a+d[0],f=t[1]+a+d[1];
            if(a) {
              
              var j=s[(r-1+s.length)%s.length].coordinates,m=s[(r+1)%s.length].coordinates,b=[m[0]-d[0],m[1]-d[1]],v=[j[0]-d[0],j[1]-d[1]],g=-(Math.atan2(b[1],b[0])-Math.atan2(v[1],v[0])),x=-(Math.atan2(v[1],v[0])-Math.PI/ 2)+g/ 2,O=p+a*Math.sin(x),y=f+a*Math.cos(x),w=p-a*Math.sin(x),C=f-a*Math.cos(x);
              i.push(Object(T.jsx)("line", {
                
                x1:O,y1:y,x2:w,y2:C,className:"print-cut-tick",stroke:"#666",strokeWidth:"0.04"
              }
              ,i.length))
            }
            i.push(Object(T.jsx)("circle", {
              
              cx:p,cy:f,r:"0.1",fill:"black"
            }
            ,i.length));
            var k=h.filter((function(e) {
              
              return c.includes(e)
            }
            )).map((function(e) {
              
              return n.pattern[e].name
            }
            )).filter((function(t) {
              
              return"undefined"!==typeof t&&(t!==e.originalPiece.name||1===h.length)
            }
            ));
            if(k.length) {
              
              var M="";
              M+=" M"+(s[r%s.length].coordinates[0]+a+t[0])+" "+(s[r%s.length].coordinates[1]+a+t[1]);
              for(var P=1;
              P<=l.length;
              P++) M+=" L"+(s[(r-P)%s.length].coordinates[0]+a+t[0])+" "+(s[(r-P)%s.length].coordinates[1]+a+t[1]);
              var I="";
              I+=" M"+(s[(r-l.length)%s.length].coordinates[0]+a+t[0])+" "+(s[(r-l.length)%s.length].coordinates[1]+a+t[1]);
              for(var S=l.length-1;
              S>=0;
              S--) I+=" L"+(s[(r-S)%s.length].coordinates[0]+a+t[0])+" "+(s[(r-S)%s.length].coordinates[1]+a+t[1]);
              var z="t"+Math.random().toString(36).substr(2),A="t"+Math.random().toString(36).substr(2);
              i.push(Object(T.jsx)("path", {
                
                d:M,stroke:"none",fill:"none",id:z
              }
              ,i.length)),i.push(Object(T.jsx)("path", {
                
                d:I,stroke:"none",fill:"none",id:A
              }
              ,i.length)),i.push(Object(T.jsx)("text", {
                
                fontSize:.4,textAnchor:"middle",dominantBaseline:"hanging",dy:.1,children:Object(T.jsx)("textPath", {
                  
                  href:"#"+z,startOffset:"50%",children:k.join(", ")
                }
                )
              }
              ,i.length)),i.push(Object(T.jsx)("text", {
                
                fontSize:.4,textAnchor:"middle",dominantBaseline:"hanging",dy:.1,children:Object(T.jsx)("textPath", {
                  
                  href:"#"+A,startOffset:"50%",children:k.join(", ")
                }
                )
              }
              ,i.length))
            }
            l.length=0
          }
          l.push(s[r%s.length].coordinates)
        }
        ,h=c;
        h<=s.length+c;
        h++) u(h)
      }
      )),i
    }
    function Pt(e,t,n) {
      
      var r=n.pattern.indexOf(e.originalPiece),a=[],i=0;
      return n.marking.forEach((function(s) {
        
        s.instances.forEach((function(o) {
          
          if(o.piece===r||n.pattern[o.piece].linkedWith===r) {
            
            var c=function(e,t) {
              
              var n=e.map((function(e) {
                
                return e.map((function(e) {
                  
                  var n=e.originalIdx;
                  return t.patternCoordinates[n]
                }
                ))
              }
              ));
              return {
                
                min:[Math.min.apply(Math,Object(S.a)(n.flat().map((function(e) {
                  
                  return e[0]
                }
                )))),Math.min.apply(Math,Object(S.a)(n.flat().map((function(e) {
                  
                  return e[1]
                }
                ))))],max:[Math.max.apply(Math,Object(S.a)(n.flat().map((function(e) {
                  
                  return e[0]
                }
                )))),Math.max.apply(Math,Object(S.a)(n.flat().map((function(e) {
                  
                  return e[1]
                }
                ))))]
              }
              
            }
            (e.edge,n),l=He(n),u=(n.settings.seamAllowance||0)/ 10,h=o.x-c.min[0],d=1-o.y-c.min[1];
            if(e.rotated) {
              
              var p=d;
              d=h,h=c.max[1]-c.min[1]-p
            }
            h*=l,d*=l,h+=t[0]+u,d+=t[1]+u,a.push(Object(T.jsx)("image", {
              
              href:s.img,width:s.width*l,height:s.height*l,x:h-s.width*l/ 2,y:d-s.height*l/ 2,transform:"".concat(e.rotated?"rotate(90) ":"","scale(").concat(o.scale,",-").concat(o.scale,") ").concat(o.mirror?"scale(-1,1) ":"","rotate(").concat(o.rotation/ Math.PI*180,")"),"transform-origin":"".concat(h," ").concat(d),filter:"opacity(0.5)"
            }
            ,i++))
          }
          
        }
        ))
      }
      )),a
    }
    function It(e,t,n) {
      
      var r=(n.settings.seamAllowance||0)/ 10;
      return Object(T.jsxs)("g", {
        
        transform:"translate(".concat(t[0],",").concat(t[1],")"),children:[Object(T.jsx)("path", {
          
          stroke:"rgb(0, 0, 0)",strokeWidth:"0.05",d:e.svgPath,fill:"white"
        }
        ),r>0&&Object(T.jsx)("path", {
          
          stroke:"#aaa",strokeWidth:"0.04",d:e.outline,fill:"none"
        }
        )]
      }
      )
    }
    function St(e) {
      
      var t=e.piece,n=e.offset,a=e.moveUp,i=Object(r.useRef)(),s=t.originalPiece.name,o=t.largestRect.cx+n[0],c=t.largestRect.cy+n[1],l=Math.min(t.largestRect.height,.8);
      return Object(r.useEffect)((function() {
        
        var e=i.current,n=null===e||void 0===e?void 0:e.getComputedTextLength();
        if(e&&n>t.largestRect.width) {
          
          var r=e.getAttribute("font-size");
          e.setAttribute("font-size",r*(t.largestRect.width/ n))
        }
        
      }
      )),s?Object(T.jsx)("text", {
        
        ref:i,className:"pieceName",x:o,y:c,textAnchor:"middle",dominantBaseline:"middle",transform:"rotate(".concat(t.largestRect.angle,")").concat(a?"translate(0, -".concat(t.largestRect.height/ 3,")"):""),"transform-origin":"".concat(o," ").concat(c),fontSize:l,children:s
      }
      ):null
    }
    function zt(e) {
      
      var t=e.piece,n=e.offset,r=t.largestRect.cx+n[0],a=t.largestRect.cy+n[1],i=1/ 12*(t.largestRect.height/ 2);
      if(i=Math.min(i,.3),"undefined"===typeof t.originalPiece.rotation) return null;
      var s=-t.originalPiece.rotation-Math.PI/ 2;
      return t.rotated&&(s+=Math.PI/ 2),Object(T.jsx)("g", {
        
        transform:"translate(".concat(r,",").concat(a,")"),children:Object(T.jsx)("g", {
          
          transform:"rotate(".concat(t.largestRect.angle,") translate(0, ").concat(-t.largestRect.height/ 4+5*t.largestRect.height/ 12,") rotate(").concat(-t.largestRect.angle,")"),"transform-origin":"".concat(r," ").concat(a),children:Object(T.jsxs)("g", {
            
            transform:"scale(".concat(i,") rotate(").concat(s/ Math.PI*180,")"),children:[Object(T.jsx)("path", {
              
              stroke:"rgb(0,0,0)",strokeWidth:"0.2",fill:"none",d:"M0-5 0 6 1 5M-1 5 0 6M6-5-6-5-5-6M-5-4-6-5M5-6 6-5 5-4"
            }
            ),Object(T.jsx)("text", {
              
              y:"-5.3",textAnchor:"middle",fontSize:"2",fontVariant:"small-caps",children:"Stretch"
            }
            ),Object(T.jsx)("text", {
              
              y:"-.2",textAnchor:"middle",fontSize:"2",fontVariant:"small-caps",transform:"rotate(90)",children:"Nap"
            }
            )]
          }
          )
        }
        )
      }
      )
    }
    n(212);
    function At(e) {
      
      var t=e.plushie,n=e.size,a=Object(r.useState)(),i=Object(A.a)(a,2),o=i[0],c=i[1];
      return Object(r.useEffect)((function() {
        
        var e=document.createElement("div");
        e.style.width=.7*(n.width+.2)+"cm",e.style.height=.7*(n.width+.2)+"cm",document.body.appendChild(e),s.a.render(Object(T.jsxs)(U, {
          
          view:"side",children:[Object(T.jsx)(L, {
            
            
          }
          ),Object(T.jsx)(D, {
            
            position:[-1,1,0]
          }
          ),Object(T.jsx)(F, {
            
            plushie:t,modules:[V,q.Immediate,function() {
              
              return function(e,t) {
                
                t.rotation.y=-.5
              }
              
            }
            ]
          }
          )]
        }
        ),e,(function() {
          
          c(e.querySelector("canvas").toDataURL("image/png")),document.body.removeChild(e),s.a.unmountComponentAtNode(e)
        }
        ))
      }
      ),[t,n]),Object(T.jsxs)("div", {
        
        className:"TitlePage",style: {
          
          "--printWidth":n.width+.2+"cm","--printHeight":n.height+"cm"
        }
        ,children:[Object(T.jsx)("h1", {
          
          children:t.name
        }
        ),Object(T.jsxs)("svg", {
          
          viewBox:"0 0 ".concat(70*n.width," 100"),className:"badge",children:[Object(T.jsx)("path", {
            
            d:"M0 0 L".concat(70*n.width," 0 L").concat(70*n.width-50," 50 L").concat(70*n.width," 100 L0 100 L 50 50 L0 0"),stroke:"#5829bb",strokeWidth:"5",fill:"none"
          }
          ),Object(T.jsx)("text", {
            
            x:70*n.width/ 2,y:"50",textAnchor:"middle",dominantBaseline:"central",children:"Made With Plushify"
          }
          )]
        }
        ),Object(T.jsx)("img", {
          
          src:o,alt:""
        }
        ),Object(T.jsx)("h2", {
          
          children:"Sewing Pattern"
        }
        ),Object(T.jsxs)("p", {
          
          children:[Math.round(t.size)," cm"]
        }
        ),Object(T.jsxs)("footer", {
          
          children:[Object(T.jsx)("div", {
            
            children:Object(T.jsx)("a", {
              
              href:"https://plushify.net/",children:"| www.plushify.net |"
            }
            )
          }
          ),Object(T.jsx)("div", {
            
            children:"Plushify is Copyright \xa9 2022 Sebastian Stamm | All rights reserved."
          }
          )]
        }
        )]
      }
      )
    }
    var Nt=function() {
      
      var e=document.createElement("style");
      return document.head.appendChild(e),e.innerHTML="@page { margin: 0; size: A4 portrait; }",function(t) {
        
        e.innerHTML="@page { margin: 0; size: "+t+" portrait; }"
      }
      
    }
    (),Et=function(e) {
      
      Object(l.a)(n,e);
      var t=Object(u.a)(n);
      function n(e) {
        
        var r;
        return Object(o.a)(this,n),(r=t.call(this,e)).rendererRef=a.a.createRef(),r.createPDF=function(e,t) {
          
          window.setTimeout(Object(p.a)(d.a.mark((function n() {
            
            return d.a.wrap((function(n) {
              
              for(;
              ;
              ) switch(n.prev=n.next) {
                
                case 0:r.setState( {
                  
                  pdf:vt(e,t)
                }
                );
                case 1:case"end":return n.stop()
              }
              
            }
            ),n)
          }
          ))),50)
        }
        ,r.updatePageSize=function(e) {
          
          r.setState( {
            
            pageSize:e,pdf:null
          }
          ),Nt(e),r.createPDF(r.props.plushie,e)
        }
        ,r.componentDidMount=function() {
          
          window.addEventListener("resize",r.recalculateScale),r.recalculateScale()
        }
        ,r.componentWillUnmount=function() {
          
          window.removeEventListener("resize",r.recalculateScale)
        }
        ,r.componentDidUpdate=function(e,t) {
          
          t.pdf!==r.state.pdf&&r.recalculateScale()
        }
        ,r.recalculateScale=function() {
          
          if(r.state.pdf&&r.rendererRef.current) for(var e=r.state.pdf,t=e.pages,n=e.size,a=t.length,i=r.rendererRef.current,s=i.clientWidth-a,o=i.clientHeight,c=n.width/ n.height,l=1;
          ;
          l++) {
            
            var u=~~(s/(o/ l*c));
            if(l*u>a) {
              
              if(a>(l-1)*u) return r.setState( {
                
                scale:1/ l
              }
              );
              var h=l-1,d=o/(l-1)*c*Math.ceil(a/ h);
              return r.setState( {
                
                scale:Math.min(s/ d,1)/(l-1)
              }
              )
            }
            
          }
          
        }
        ,r.state= {
          
          pageSize:"A4",pdf:null,scale:null
        }
        ,Nt("A4"),r.createPDF(e.plushie,"A4"),r
      }
      return Object(c.a)(n,[ {
        
        key:"render",value:function() {
          
          var e=this.state,t=e.scale,n=e.pdf,r=e.pageSize,a=this.props.plushie;
          return Object(T.jsxs)("div", {
            
            className:"plushie-content",children:[Object(T.jsx)(v.a, {
              
              attached:!0,className:"plushie-info",children:Object(T.jsx)(dt, {
                
                pageSize:r,updatePageSize:this.updatePageSize,pdf:n,name:a.name
              }
              )
            }
            ),Object(T.jsx)("div", {
              
              ref:this.rendererRef,className:"plushie-render",style: {
                
                lineHeight:"0","--scale":t?100*t+"%":"100%"
              }
              ,children:t&&n?Object(T.jsxs)(T.Fragment, {
                
                children:[Object(T.jsx)(At, {
                  
                  plushie:a,size:n.size
                }
                ),n.pages.map((function(e,t) {
                  
                  return Object(T.jsx)(kt, {
                    
                    plushie:a,content:e,getConnectedPatterns:n.getConnectedPatterns,size:n.size
                  }
                  ,t)
                }
                ))]
              }
              ):Object(T.jsx)("div", {
                
                style: {
                  
                  position:"relative",width:"100%",height:"100%",left:"1px"
                }
                ,children:Object(T.jsx)(m.a, {
                  
                  active:!0,inverted:!0,children:Object(T.jsx)(b.a, {
                    
                    inverted:!0,size:"huge",children:"Generating Pattern"
                  }
                  )
                }
                )
              }
              )
            }
            )]
          }
          )
        }
        
      }
      ]),n
    }
    (r.Component),Lt=(n(213),["image/png"]),Dt=100/ 2048,Ft=function(e) {
      
      Object(l.a)(n,e);
      var t=Object(u.a)(n);
      function n() {
        
        var e;
        Object(o.a)(this,n);
        for(var r=arguments.length,a=new Array(r),i=0;
        i<r;
        i++) a[i]=arguments[i];
        return(e=t.call.apply(t,[this].concat(a))).renderMarking=function(t,n) {
          
          return Object(T.jsxs)(xe.a, {
            
            className:"marking-card existing-marking",children:[Object(T.jsx)(P.a, {
              
              src:t.img
            }
            ),Object(T.jsx)(xe.a.Content, {
              
              
            }
            ),Object(T.jsxs)(xe.a.Content, {
              
              extra:!0,children:[Object(T.jsx)(O.a, {
                
                basic:!0,fluid:!0,positive:!0,className:"marking-button",onClick:function() {
                  
                  e.props.addInstance(n)
                }
                ,children:"Add To Model"
              }
              ),Object(T.jsx)(O.a, {
                
                basic:!0,fluid:!0,negative:!0,className:"marking-button",onClick:function() {
                  
                  e.props.updatePlushie( {
                    
                    marking: {
                      
                      $splice:[[n,1]]
                    }
                    
                  }
                  )
                }
                ,children:"Remove"
              }
              )]
            }
            )]
          }
          ,n)
        }
        ,e.upload=function() {
          
          var t=document.createElement("input");
          t.setAttribute("type","file"),t.setAttribute("accept",Lt.join(",")),t.addEventListener("change",(function() {
            
            var n=t.files[0];
            if(-1!==Lt.indexOf(n.type)) {
              
              var r=new FileReader;
              r.addEventListener("load",(function(t) {
                
                var n=t.target.result,r=new Image;
                r.addEventListener("load",(function(t) {
                  
                  var a=r.naturalWidth/ r.naturalHeight;
                  e.props.updatePlushie( {
                    
                    marking: {
                      
                      $push:[ {
                        
                        height:Dt/ a,width:Dt,instances:[],node:r,img:n
                      }
                      ]
                    }
                    
                  }
                  )
                }
                )),r.src=n
              }
              )),r.readAsDataURL(n)
            }
            
          }
          )),t.click()
        }
        ,e
      }
      return Object(c.a)(n,[ {
        
        key:"render",value:function() {
          
          return Object(T.jsxs)("div", {
            
            children:[Object(T.jsx)(w.a, {
              
              as:"h1",children:"Markings"
            }
            ),Object(T.jsxs)(xe.a.Group, {
              
              children:[Object(T.jsxs)(xe.a, {
                
                className:"marking-card new-marking",onClick:this.upload,children:[Object(T.jsx)(xe.a.Content, {
                  
                  className:"new-marking-picture",children:Object(T.jsxs)("div", {
                    
                    children:[Object(T.jsx)("div", {
                      
                      className:"leaf-container",children:Object(T.jsx)(y.a, {
                        
                        name:"paw",size:"massive"
                      }
                      )
                    }
                    ),Object(T.jsx)("div", {
                      
                      className:"plus-container",children:Object(T.jsx)(y.a, {
                        
                        name:"plus",size:"huge"
                      }
                      )
                    }
                    )]
                  }
                  )
                }
                ),Object(T.jsx)(xe.a.Content, {
                  
                  children:Object(T.jsx)(xe.a.Header, {
                    
                    style: {
                      
                      textAlign:"center"
                    }
                    ,children:"Upload New Marking"
                  }
                  )
                }
                )]
              }
              ),this.props.plushie.marking.map(this.renderMarking)]
            }
            )]
          }
          )
        }
        
      }
      ]),n
    }
    (r.Component),Rt=n(16);
    E.m.lambert.fragmentShader=E.m.lambert.fragmentShader.replace("#include <color_fragment>","diffuseColor.rgb *= vColor;\n#ifdef USE_MAP\ndiffuseColor.rgb = mix(vColor.rgb, texelColor.rgb, texelColor.a);\n#endif");
    var Tt=2048;
    function Ut() {
      
      var e,t,n=Wt().ctx,r=function(r,a) {
        
        var i=Wt(),s=i.canvas,o=i.ctx,c=new E.n(s);
        return a.material.map=c,function(r,a,i) {
          
          t=r,l("clearRect",0,0,Tt,Tt),r.marking.forEach((function(t,r) {
            
            t.instances.forEach((function(a,i) {
              
              var s=t.width*a.scale*Tt,c=t.height*a.scale*Tt,u=a.x*Tt,h=a.y*Tt;
              l("save"),l("translate",u,h),a.mirror&&l("scale",-1,1),l("rotate",a.rotation),o.drawImage(t.node,-s/ 2,-c/ 2,s,c),n.fillStyle="rgba(".concat(r,", ").concat(i,", 1, 1)"),n.fillRect(-s/ 2,-c/ 2,s,c),function(t,n) {
                
                return e&&t===e[0]&&n===e[1]
              }
              (r,i)&&(o.strokeStyle="black",o.strokeRect(-s/ 2,-c/ 2,s,c),function(e,t,r,a) {
                
                var i=20.48;
                o.fillStyle="gray",n.fillStyle="rgba(".concat(e,", ").concat(t,", 2, 1)"),l("fillRect",-r/ 2-i/ 2,-a/ 2-i/ 2,i,i),l("fillRect",r/ 2-i/ 2,-a/ 2-i/ 2,i,i),l("fillRect",-r/ 2-i/ 2,a/ 2-i/ 2,i,i),l("fillRect",r/ 2-i/ 2,a/ 2-i/ 2,i,i)
              }
              (r,i,s,c)),l("restore")
            }
            ))
          }
          )),c.needsUpdate=!0,i.renderer.render(i.scene,i.camera)
        }
        ;
        function l(e) {
          
          for(var t=arguments.length,r=new Array(t>1?t-1:0),a=1;
          a<t;
          a++) r[a-1]=arguments[a];
          o[e].apply(o,r),n[e].apply(n,r)
        }
        
      }
      ;
      return r.getMarkingAt=function(e) {
        
        var r=e.x,a=e.y,i= {
          
          x:Math.round(r*Tt),y:Tt-Math.round(a*Tt)
        }
        ,s=n.getImageData(i.x,i.y,1,1).data;
        return 0!==s[2]?t.marking[s[0]].instances[s[1]]:void 0
      }
      ,r.isDragHandleAt=function(e) {
        
        var t=e.x,r=e.y,a= {
          
          x:Math.round(t*Tt),y:Tt-Math.round(r*Tt)
        }
        ;
        return 2===n.getImageData(a.x,a.y,1,1).data[2]
      }
      ,r.focus=function(t) {
        
        e=t
      }
      ,r
    }
    function Wt() {
      
      var e=document.createElement("canvas");
      return e.setAttribute("width",Tt),e.setAttribute("height",Tt), {
        
        canvas:e,ctx:e.getContext("2d")
      }
      
    }
    n(214);
    var _t=function(e) {
      
      Object(l.a)(n,e);
      var t=Object(u.a)(n);
      function n(e) {
        
        var r;
        return Object(o.a)(this,n),(r=t.call(this,e)).updateInstance=function(e,t) {
          
          r.props.updatePlushie( {
            
            marking:Object(Rt.a)( {
              
              
            }
            ,e[0], {
              
              instances:Object(Rt.a)( {
                
                
              }
              ,e[1],t)
            }
            )
          }
          )
        }
        ,r.updatePosition=function(e,t) {
          
          r.updateInstance(e, {
            
            x: {
              
              $set:t.x
            }
            ,y: {
              
              $set:t.y
            }
            
          }
          )
        }
        ,r.getTemplateForInstance=function(e) {
          
          return r.props.plushie.marking.filter((function(t) {
            
            return t.instances.some((function(t) {
              
              return t===e
            }
            ))
          }
          ))[0]
        }
        ,r.hover=function(e,t) {
          
          if(r.state.dragging) if(r.state.originalScale) {
            
            var n=r.props.plushie.marking[r.state.dragging[0]].instances[r.state.dragging[1]],a=r.state.dragOffset,i= {
              
              x:e.uv.x-n.x,y:1-e.uv.y-n.y
            }
            ,s=Math.sqrt(Math.pow(a.x,2)+Math.pow(a.y,2)),o=Math.sqrt(Math.pow(i.x,2)+Math.pow(i.y,2)),c=r.state.originalScale*(o/ s),l=Math.atan2(i.y,i.x)-Math.atan2(a.y,a.x),u=n.mirror?r.state.originalRotation-l:r.state.originalRotation+l;
            r.updateInstance(r.state.dragging, {
              
              scale: {
                
                $set:c
              }
              ,rotation: {
                
                $set:u
              }
              
            }
            )
          }
          else {
            
            var h= {
              
              x:e.uv.x-r.state.dragOffset.x,y:1-e.uv.y-r.state.dragOffset.y
            }
            ;
            r.updatePosition(r.state.dragging,h)
          }
          var d=r.MarkingBehavior.getMarkingAt(e.uv);
          d?r.isFocussed(d)?r.MarkingBehavior.isDragHandleAt(e.uv)?t.renderer.domElement.style.cursor="nwse-resize":t.renderer.domElement.style.cursor="move":t.renderer.domElement.style.cursor="pointer":t.renderer.domElement.style.cursor="default"
        }
        ,r.unhover=function(e) {
          
          e.renderer.domElement.style.cursor="default"
        }
        ,r.mouseDown=function(e,t) {
          
          if(e) {
            
            var n=r.MarkingBehavior.getMarkingAt(e.uv);
            if(r.isFocussed(n)) {
              
              var a= {
                
                x:e.uv.x-n.x,y:1-e.uv.y-n.y
              }
              ;
              r.setState( {
                
                dragging:r.getInstanceIndizes(n),dragOffset:a
              }
              ),r.MarkingBehavior.isDragHandleAt(e.uv)&&r.setState( {
                
                originalScale:n.scale,originalRotation:n.rotation
              }
              )
            }
            
          }
          
        }
        ,r.getPatterPieceIndexByFaceIndex=function(e) {
          
          var t=r.props.plushie.pattern;
          return t.indexOf(t.filter((function(t) {
            
            return-1!==t.faces.indexOf(e)
          }
          ))[0])
        }
        ,r.updatePieceForMarking=function(e,t) {
          
          r.updateInstance(e, {
            
            piece: {
              
              $set:r.getPatterPieceIndexByFaceIndex(t)
            }
            
          }
          )
        }
        ,r.mouseUp=function(e,t) {
          
          r.state.dragging&&(r.updatePieceForMarking(r.state.dragging,e.faceIndex),r.setState( {
            
            dragging:!1,originalScale:null,originalRotation:null
          }
          ))
        }
        ,r.getInstanceIndizes=function(e) {
          
          var t=r.getTemplateForInstance(e);
          return[r.props.plushie.marking.indexOf(t),t.instances.indexOf(e)]
        }
        ,r.isFocussed=function(e) {
          
          if(!e) return!1;
          var t=r.getInstanceIndizes(e),n=r.props.focus;
          return n&&t[0]===n[0]&&t[1]===n[1]
        }
        ,r.createNewInstance=function(e,t) {
          
          return {
            
            mirror:!1,scale:1,rotation:0,piece:r.getPatterPieceIndexByFaceIndex(e),x:t.x,y:1-t.y
          }
          
        }
        ,r.addInstance=function(e) {
          
          var t=e.faceIndex,n=e.uv;
          r.props.updatePlushie( {
            
            marking:Object(Rt.a)( {
              
              
            }
            ,r.props.addInstance, {
              
              instances: {
                
                $push:[r.createNewInstance(t,n)]
              }
              
            }
            )
          }
          ),r.props.addedInstance()
        }
        ,r.click=function(e,t) {
          
          if(e) if(void 0!==r.props.addInstance) r.addInstance(e);
          else {
            
            var n=r.MarkingBehavior.getMarkingAt(e.uv);
            if(n) {
              
              var a=r.getInstanceIndizes(n);
              r.isFocussed(n)?r.checkForDoubleClick(a):r.props.focusInstance(a)
            }
            else r.props.blurInstance()
          }
          else void 0!==r.props.addInstance&&r.props.addedInstance(),r.props.blurInstance()
        }
        ,r.checkForDoubleClick=function(e) {
          
          r.doubleClickTimeout?(window.clearTimeout(r.doubleClickTimeout),r.doubleClickTimeout=void 0,r.doubleClick(e)):r.doubleClickTimeout=window.setTimeout((function() {
            
            r.doubleClickTimeout=void 0
          }
          ),300)
        }
        ,r.doubleClick=function(e) {
          
          r.updateInstance(e, {
            
            mirror: {
              
              $set:!r.props.plushie.marking[e[0]].instances[e[1]].mirror
            }
            
          }
          )
        }
        ,r.keyDown=function(e) {
          
          "Delete"===e.key&&r.props.focus&&(r.props.updatePlushie( {
            
            marking:Object(Rt.a)( {
              
              
            }
            ,r.props.focus[0], {
              
              instances: {
                
                $splice:[[r.props.focus[1],1]]
              }
              
            }
            )
          }
          ),r.props.blurInstance())
        }
        ,r.MarkingBehavior=Ut(),r.state= {
          
          dragging:!1
        }
        ,r
      }
      return Object(c.a)(n,[ {
        
        key:"render",value:function() {
          
          return this.MarkingBehavior.focus(this.props.focus),Object(T.jsxs)("div", {
            
            className:"Marking Renderer",children:[Object(T.jsxs)(U, {
              
              children:[Object(T.jsx)(L, {
                
                
              }
              ),Object(T.jsx)(D, {
                
                
              }
              ),Object(T.jsx)(F, {
                
                plushie:this.props.plushie,modules:[B( {
                  
                  hover:this.hover,click:this.click,unhover:this.unhover,mouseDown:this.mouseDown,mouseUp:this.mouseUp
                }
                ),V,this.MarkingBehavior]
              }
              ),Object(T.jsx)(_, {
                
                disabled:this.state.dragging
              }
              ),Object(T.jsx)(H, {
                
                handler:this.keyDown
              }
              )]
            }
            ),void 0!==this.props.addInstance&&Object(T.jsx)("div", {
              
              className:"hint",children:"Click on the model to add the selected marking."
            }
            ),this.props.focus&&Object(T.jsx)("div", {
              
              className:"hint",children:"Click and drag the marking to move. Click and drag the handles to resize and rotate. Double-click to mirror. Press Del to delete."
            }
            )]
          }
          )
        }
        
      }
      ]),n
    }
    (r.Component),Vt=function(e) {
      
      Object(l.a)(n,e);
      var t=Object(u.a)(n);
      function n(e) {
        
        var r;
        return Object(o.a)(this,n),(r=t.call(this,e)).focusInstance=function(e) {
          
          r.setState( {
            
            selectedInstance:e
          }
          )
        }
        ,r.blurInstance=function() {
          
          r.setState( {
            
            selectedInstance:null
          }
          )
        }
        ,r.addInstance=function(e) {
          
          r.setState( {
            
            addInstance:e
          }
          )
        }
        ,r.addedInstance=function() {
          
          r.setState( {
            
            addInstance:void 0
          }
          )
        }
        ,r.createPlushieImage=Se()((function() {
          
          var e=document.createElement("div");
          e.style.width="270px",e.style.height="250px",document.body.appendChild(e),s.a.render(Object(T.jsxs)(U, {
            
            view:"side",children:[Object(T.jsx)(L, {
              
              
            }
            ),Object(T.jsx)(D, {
              
              position:[-1,1,0]
            }
            ),Object(T.jsx)(F, {
              
              plushie:r.props.plushie,modules:[V,q.Immediate,function() {
                
                return function(e,t) {
                  
                  t.rotation.y=-.5
                }
                
              }
              ]
            }
            )]
          }
          ),e,(function() {
            
            r.props.updatePlushie( {
              
              image: {
                
                $set:e.querySelector("canvas").toDataURL("image/png")
              }
              
            }
            ),document.body.removeChild(e),s.a.unmountComponentAtNode(e)
          }
          ))
        }
        ),300),r.state= {
          
          selectedInstance:null
        }
        ,r
      }
      return Object(c.a)(n,[ {
        
        key:"render",value:function() {
          
          var e=this,t=function() {
            
            var t;
            (t=e.props).updatePlushie.apply(t,arguments),e.createPlushieImage()
          }
          ;
          return Object(T.jsxs)("div", {
            
            className:"plushie-content",children:[Object(T.jsx)(v.a, {
              
              attached:!0,className:"plushie-info",children:Object(T.jsx)(Ft, {
                
                plushie:this.props.plushie,updatePlushie:t,addInstance:this.addInstance
              }
              )
            }
            ),Object(T.jsx)("div", {
              
              className:"plushie-render",children:Object(T.jsx)(_t, {
                
                plushie:this.props.plushie,updatePlushie:t,focusInstance:this.focusInstance,blurInstance:this.blurInstance,focus:this.state.selectedInstance,addInstance:this.state.addInstance,addedInstance:this.addedInstance
              }
              )
            }
            )]
          }
          )
        }
        
      }
      ]),n
    }
    (r.Component),Bt=function() {
      
      function e(t,n) {
        
        Object(o.a)(this,e),this.x=t,this.y=n
      }
      return Object(c.a)(e,[ {
        
        key:"copy",value:function() {
          
          return new e(this.x,this.y)
        }
        
      }
      , {
        
        key:"getLength",value:function() {
          
          return Math.sqrt(Math.pow(this.x,2)+Math.pow(this.y,2))
        }
        
      }
      , {
        
        key:"setLength",value:function(e) {
          
          var t=this.x*e/ this.getLength(),n=this.y*e/ this.getLength();
          return this.x=t,this.y=n,this
        }
        
      }
      , {
        
        key:"invert",value:function() {
          
          return this.x=-this.x,this.y=-this.y,this
        }
        
      }
      , {
        
        key:"round",value:function() {
          
          return this.x=Math.round(this.x),this.y=Math.round(this.y),this
        }
        
      }
      , {
        
        key:"subVector",value:function(e) {
          
          this.x-=e.x,this.y-=e.y
        }
        
      }
      ]),e
    }
    (),Ht=function() {
      
      function e(t) {
        
        var n=this;
        Object(o.a)(this,e),this.changeColor=function() {
          
          n.addStitch(13,-1,"jump"),n.addStitch(-13,1,"jump"),n.addStitch(0,0,"color"),n.colorChanges++
        }
        ,this.trim=function() {
          
          n.addStitch(-2,-2,"jump"),n.addStitch(4,4,"jump"),n.addStitch(-2,-2,"jump")
        }
        ,this.recalculateDimensions=function() {
          
          n.dimensions.minX=Math.min(n.dimensions.minX,n.position.x),n.dimensions.minY=Math.min(n.dimensions.minY,n.position.y),n.dimensions.maxX=Math.max(n.dimensions.maxX,n.position.x),n.dimensions.maxY=Math.max(n.dimensions.maxY,n.position.y)
        }
        ,this.constructHeader=function() {
          
          var e=[];
          return e.push.apply(e,Object(S.a)(Yt("LA:plushify        "))),e.push(13),e.push.apply(e,Object(S.a)(Yt("ST:"+$t(n.stitchCount,7)))),e.push(13),e.push.apply(e,Object(S.a)(Yt("CO:"+$t(n.colorChanges,3)))),e.push(13),e.push.apply(e,Object(S.a)(Yt("+X:"+$t(n.dimensions.maxX,5)))),e.push(13),e.push.apply(e,Object(S.a)(Yt("-X:"+$t(n.dimensions.minX,5)))),e.push(13),e.push.apply(e,Object(S.a)(Yt("+Y:"+$t(n.dimensions.maxY,5)))),e.push(13),e.push.apply(e,Object(S.a)(Yt("-Y:"+$t(n.dimensions.minY,5)))),e.push(13),e.push.apply(e,Object(S.a)(Yt("AX:+    0"))),e.push(13),e.push.apply(e,Object(S.a)(Yt("AY:+    0"))),e.push(13),e.push.apply(e,Object(S.a)(Yt("MX:+    0"))),e.push(13),e.push.apply(e,Object(S.a)(Yt("MY:+    0"))),e.push(13),e.push.apply(e,Object(S.a)(Yt("PD:******"))),e.push.apply(e,[13,26].concat(Object(S.a)(new Array(387).fill(32)))),e
        }
        ,this.stitchCount=1,this.body=[],this.position= {
          
          x:0,y:0
        }
        ,this.dimensions= {
          
          minX:0,maxX:0,minY:0,maxY:0
        }
        ,this.colorChanges=0,this.lastOperation=null,this.lastVector=null,this.stitchLength=20
      }
      return Object(c.a)(e,[ {
        
        key:"getResult",value:function() {
          
          var e=this.constructHeader();
          return e.push.apply(e,Object(S.a)(this.body)),e.push(0,0,243,26),e
        }
        
      }
      , {
        
        key:"moveTo",value:function(e,t) {
          
          var n=new Bt(e-this.position.x,t-this.position.y);
          if("line"===this.lastOperation) {
            
            var r=this.lastVector.invert();
            r.getLength()>3*this.stitchLength&&r.setLength(3*this.stitchLength).round(),this.lineTo(this.position.x+r.x,this.position.y+r.y),this.lineTo(this.position.x-r.x,this.position.y-r.y)
          }
          for(;
          n.getLength();
          ) {
            
            var a=n.copy();
            a.getLength()>121&&a.setLength(121).round(),this.addStitch(a.x,a.y,"jump"),n.subVector(a)
          }
          this.lastOperation="jump"
        }
        
      }
      , {
        
        key:"lineTo",value:function(e,t) {
          
          var n=new Bt(e-this.position.x,t-this.position.y);
          if(this.lastVector=n.copy(),"line"!==this.lastOperation) {
            
            this.lastOperation="line";
            var r=n.copy();
            r.getLength()>3*this.stitchLength&&r.setLength(3*this.stitchLength).round(),this.lineTo(this.position.x+r.x,this.position.y+r.y),this.lineTo(this.position.x-r.x,this.position.y-r.y)
          }
          for(;
          n.getLength();
          ) {
            
            var a=n.copy();
            a.getLength()>this.stitchLength&&a.setLength(this.stitchLength).round(),this.addStitch(a.x,a.y),n.subVector(a)
          }
          
        }
        
      }
      , {
        
        key:"addStitch",value:function(e,t,n) {
          
          this.stitchCount++;
          var r=0,a=0,i=0;
          (e>121||e<-121)&&console.error("x is not in valid range [-121,121] , x = %d\n",e),(t>121||t<-121)&&console.error("y is not in valid range [-121,121] , y = %d\n",t),this.position.x+=e,this.position.y+=t,e>=41&&(i+=4,e-=81),e<=-41&&(i+=8,e+=81),e>=14&&(a+=4,e-=27),e<=-14&&(a+=8,e+=27),e>=5&&(r+=4,e-=9),e<=-5&&(r+=8,e+=9),e>=2&&(a+=1,e-=3),e<=-2&&(a+=2,e+=3),e>=1&&(r+=1,e-=1),e<=-1&&(r+=2,e+=1),0!==e&&console.error("x should be zero yet x = %d\n",e),t>=41&&(i+=32,t-=81),t<=-41&&(i+=16,t+=81),t>=14&&(a+=32,t-=27),t<=-14&&(a+=16,t+=27),t>=5&&(r+=32,t-=9),t<=-5&&(r+=16,t+=9),t>=2&&(a+=128,t-=3),t<=-2&&(a+=64,t+=3),t>=1&&(r+=128,t-=1),t<=-1&&(r+=64,t+=1),0!==t&&console.error("y should be zero yet y = %d\n",t),i|=3,"jump"===n?i+=128:"color"===n&&(i+=128,i+=64),this.recalculateDimensions(),this.body.push(r,a,i)
        }
        
      }
      ]),e
    }
    ();
    function Yt(e) {
      
      return e.split("").map((function(e) {
        
        return e.charCodeAt(0)
      }
      ))
    }
    function $t(e,t) {
      
      for(var n=""+e;
      n.length<t;
      ) n=" "+n;
      return n
    }
    var qt=function(e) {
      
      Object(l.a)(n,e);
      var t=Object(u.a)(n);
      function n() {
        
        return Object(o.a)(this,n),t.apply(this,arguments)
      }
      return Object(c.a)(n,[ {
        
        key:"render",value:function() {
          
          var e=_e(this.props.piece,this.props.plushie.faces,this.props.plushie.patternCoordinates).edge;
          if(!e.length) return Object(T.jsx)("div", {
            
            style: {
              
              height:"290px",backgroundColor:"lightgray",textAlign:"center",color:"white",lineHeight:"145px",fontSize:"2em"
            }
            ,children:"Pattern Shape not supported!"
          }
          );
          var t=this.props.piece.rotation||0,n=Math.sin(t),r=Math.cos(t),a=e.map((function(e) {
            
            return e.map((function(e) {
              
              var t=e.coordinates;
              return[t[0]*r-t[1]*n,t[0]*n+t[1]*r]
            }
            ))
          }
          )),i="";
          a.forEach((function(e) {
            
            i+=" M"+e[0][0]+" "+e[0][1];
            for(var t=1;
            t<e.length;
            t++) i+=" L"+e[t][0]+" "+e[t][1]
          }
          ));
          var s=[Math.min.apply(Math,Object(S.a)(a.flat().map((function(e) {
            
            return e[0]
          }
          )))),Math.min.apply(Math,Object(S.a)(a.flat().map((function(e) {
            
            return e[1]
          }
          ))))],o=[Math.max.apply(Math,Object(S.a)(a.flat().map((function(e) {
            
            return e[0]
          }
          )))),Math.max.apply(Math,Object(S.a)(a.flat().map((function(e) {
            
            return e[1]
          }
          ))))],c=Math.max(o[0]-s[0],o[1]-s[1]);
          return Object(T.jsxs)("div", {
            
            children:[Object(T.jsx)("svg", {
              
              viewBox:s[0]+" "+s[1]+" "+(o[0]-s[0])+" "+(o[1]-s[1]),preserveAspectRatio:"xMidYMid meet",height:"290px",width:"290px",children:Object(T.jsx)("path", {
                
                d:i,stroke:"rgb(0, 0, 0)",strokeWidth:.009*c,fill:"#d4c1ff"
              }
              )
            }
            ),Object(T.jsxs)("div", {
              
              style: {
                
                textAlign:"center"
              }
              ,children:[Object(T.jsx)(y.a, {
                
                name:"minus"
              }
              )," Fur Direction ",Object(T.jsx)(y.a, {
                
                name:"arrow right"
              }
              )]
            }
            )]
          }
          )
        }
        
      }
      ]),n
    }
    (r.Component);
    function Xt(e,t) {
      
      var n=e.pattern,r=1;
      return r+=n.filter((function(e) {
        
        return e.linkedWith===t
      }
      )).length,n[t].flat&&(r*=2),r
    }
    var Gt=function(e) {
      
      Object(l.a)(n,e);
      var t=Object(u.a)(n);
      function n() {
        
        var e;
        Object(o.a)(this,n);
        for(var r=arguments.length,a=new Array(r),i=0;
        i<r;
        i++) a[i]=arguments[i];
        return(e=t.call.apply(t,[this].concat(a))).toggleFlat=function() {
          
          var t=e.props,n=t.plushie,r=t.selection,a=!n.pattern[r].flat;
          e.props.updatePlushie( {
            
            pattern:Object(Rt.a)( {
              
              
            }
            ,r, {
              
              flat: {
                
                $set:a
              }
              
            }
            )
          }
          )
        }
        ,e.updateName=function(t,n) {
          
          var r=n.value,a=e.props.selection;
          e.props.updatePlushie( {
            
            pattern:Object(Rt.a)( {
              
              
            }
            ,a, {
              
              name: {
                
                $set:r
              }
              
            }
            )
          }
          )
        }
        ,e.downloadDst=function() {
          
          var t=e.props,n=t.selection,r=t.plushie,a=r.pattern[n];
          if(a) {
            
            var i=_e(a,r.faces,r.patternCoordinates).edge,s=[],o=[];
            r.faces.forEach((function(e) {
              
              for(var t=0;
              t<3;
              t++) s[e.nodes[t]]=s[e.nodes[t]]||new Set,s[e.nodes[t]].add(e.patternCoordinateIdx[t]),o[e.patternCoordinateIdx[t]]=e.nodes[t]
            }
            ));
            var c=[],l=100*He(r);
            i.forEach((function(e) {
              
              e.forEach((function(e) {
                
                var t=o[e.originalIdx];
                e.numConnections=s[t].size,e.coordinates=e.coordinates.map((function(e) {
                  
                  return e*l
                }
                ))
              }
              )),e.pop();
              var t=e.findIndex((function(e) {
                
                return 1!==e.numConnections
              }
              ));
              e.unshift.apply(e,e.splice(t,e.length)),e.push(e[0]);
              for(var n=[],r=0;
              r<e.length;
              r++) e[r+1]&&1===e[r+1].numConnections||1===e[r].numConnections?n.push(e[r]):n.length&&1!==e[r].numConnections&&(n.push(e[r]),c.push(n),n=[],r--);
              n.length&&c.push(n)
            }
            ));
            var u=Math.min.apply(Math,Object(S.a)(c.flat().map((function(e) {
              
              return e.coordinates[0]
            }
            )))),h=Math.min.apply(Math,Object(S.a)(c.flat().map((function(e) {
              
              return e.coordinates[1]
            }
            )))),d=c.map((function(e) {
              
              return e.map((function(e) {
                
                return[Math.round(e.coordinates[0]-u),Math.round(e.coordinates[1]-h)]
              }
              ))
            }
            )),p=new Ht;
            d.forEach((function(e) {
              
              p.moveTo(e[0][0],e[0][1]);
              for(var t=1;
              t<e.length;
              t++) p.lineTo(e[t][0],e[t][1])
            }
            )),p.moveTo(0,0),Pe.a.saveAs(new Blob([new Uint8Array(p.getResult())]),(a.name||"plushify")+".dst")
          }
          
        }
        ,e
      }
      return Object(c.a)(n,[ {
        
        key:"componentDidUpdate",value:function(e) {
          
          var t=this.props,n=t.selection;
          t.plushie.pattern[n]&&e.selection!==n&&this.nameInput.focus()
        }
        
      }
      , {
        
        key:"render",value:function() {
          
          var e=this,t=this.props,n=t.selection,r=t.plushie,a=r.pattern[n],i=a?Object(T.jsx)(qt, {
            
            piece:a,plushie:r
          }
          ):Object(T.jsx)("div", {
            
            style: {
              
              height:"290px",backgroundColor:"lightgray",textAlign:"center",color:"white",lineHeight:"290px",fontSize:"2em"
            }
            ,children:"No Selection"
          }
          ),s=a?Object(T.jsxs)("span", {
            
            children:["cut ",Xt(r,n)," for sewing"]
          }
          ):Object(T.jsx)("span", {
            
            children:"click on model to select pattern piece"
          }
          );
          return Object(T.jsxs)(xe.a, {
            
            style: {
              
              margin:"auto"
            }
            ,children:[i,Object(T.jsx)(xe.a.Content, {
              
              children:Object(T.jsxs)(We.a, {
                
                children:[Object(T.jsx)(We.a.Field, {
                  
                  children:Object(T.jsx)(Le.a, {
                    
                    placeholder:"Name",disabled:!a,onChange:this.updateName,value:a&&a.name||"",ref:function(t) {
                      
                      e.nameInput=t
                    }
                    
                  }
                  )
                }
                ),Object(T.jsxs)(We.a.Field, {
                  
                  children:[Object(T.jsx)(O.a, {
                    
                    type:"button",attached:"left",toggle:!0,active:a&&a.flat,disabled:!a,onClick:this.toggleFlat,style: {
                      
                      width:"50%"
                    }
                    ,children:"Flat"
                  }
                  ),Object(T.jsx)(O.a, {
                    
                    type:"button",attached:"right",toggle:!0,active:this.props.setFurDirection,onClick:this.props.toggleSetFurDirection,disabled:!a,style: {
                      
                      width:"50%"
                    }
                    ,children:"Fur Direction"
                  }
                  )]
                }
                ),Object(T.jsx)(We.a.Field, {
                  
                  children:Object(T.jsxs)(O.a, {
                    
                    type:"button",fluid:!0,icon:!0,attached:!0,disabled:!a,onClick:this.downloadDst,children:[Object(T.jsx)(y.a, {
                      
                      name:"download"
                    }
                    )," .dst for automatic sewing"]
                  }
                  )
                }
                )]
              }
              )
            }
            ),Object(T.jsx)(xe.a.Content, {
              
              extra:!0,children:s
            }
            )]
          }
          )
        }
        
      }
      ]),n
    }
    (r.Component);
    n(215);
    function Jt(e) {
      
      return Object(T.jsxs)("div", {
        
        className:"pattern-info-container",children:[Object(T.jsx)(w.a, {
          
          as:"h1",children:"Pattern"
        }
        ),Object(T.jsx)(Gt, {
          
          selection:e.selection,plushie:e.plushie,updatePlushie:e.updatePlushie,setFurDirection:e.setFurDirection,toggleSetFurDirection:e.toggleSetFurDirection
        }
        )]
      }
      )
    }
    var Zt=[.6,.6,.6],Qt=[.8,.8,.8],Kt=[.76,.64,1],en=[.76,.64,1];
    n(216);
    var tn=function(e) {
      
      Object(l.a)(n,e);
      var t=Object(u.a)(n);
      function n(e) {
        
        var r;
        return Object(o.a)(this,n),(r=t.call(this,e)).hover=function(e) {
          
          var t=r.props.plushie.pattern.find((function(t) {
            
            return-1!==t.faces.indexOf(e.faceIndex)
          }
          ));
          r.props.setHoverPiece(r.props.plushie.pattern.indexOf(t))
        }
        ,r.unhover=function() {
          
          r.props.setHoverPiece(void 0)
        }
        ,r.click=function(e) {
          
          if(e) {
            
            var t=r.props.plushie.pattern.find((function(t) {
              
              return-1!==t.faces.indexOf(e.faceIndex)
            }
            ));
            "number"===typeof t.linkedWith?r.props.setSelectedPiece(t.linkedWith):r.props.setSelectedPiece(r.props.plushie.pattern.indexOf(t))
          }
          else r.props.setSelectedPiece(void 0)
        }
        ,r.mouseDown=function(e) {
          
          if(r.props.setFurDirection&&e) {
            
            var t=r.props.plushie.pattern.find((function(t) {
              
              return-1!==t.faces.indexOf(e.faceIndex)
            }
            )),n="number"===typeof t.linkedWith?t.linkedWith:r.props.plushie.pattern.indexOf(t);
            r.props.selection===n&&r.setState( {
              
              dragging: {
                
                x:e.uv.x,y:e.uv.y
              }
              
            }
            )
          }
          
        }
        ,r.mouseUp=function(e) {
          
          if(r.props.setFurDirection&&e) {
            
            var t=r.props,n=t.plushie,a=t.selection,i=n.pattern.find((function(t) {
              
              return-1!==t.faces.indexOf(e.faceIndex)
            }
            ));
            if(a===("number"===typeof i.linkedWith?i.linkedWith:r.props.plushie.pattern.indexOf(i))) {
              
              var s=-Math.atan2(e.uv.y-r.state.dragging.y,e.uv.x-r.state.dragging.x);
              r.props.updatePlushie( {
                
                pattern:Object(Rt.a)( {
                  
                  
                }
                ,a, {
                  
                  rotation: {
                    
                    $set:s
                  }
                  
                }
                )
              }
              ),r.props.toggleSetFurDirection()
            }
            
          }
          r.setState( {
            
            dragging:!1
          }
          )
        }
        ,r.colors=function() {
          
          var e,t,n=function() {
            
            return function(n,r) {
              
              var a=r.geometry.getAttribute("color");
              n.pattern.forEach((function(r) {
                
                var i=Zt;
                r===t?i=Kt:"undefined"!==typeof r.linkedWith&&n.pattern[r.linkedWith]===t?i=en:r===e&&(i=Qt),r.faces.forEach((function(e) {
                  
                  a.array[9*e]=i[0],a.array[9*e+1]=i[1],a.array[9*e+2]=i[2],a.array[9*e+3]=i[0],a.array[9*e+4]=i[1],a.array[9*e+5]=i[2],a.array[9*e+6]=i[0],a.array[9*e+7]=i[1],a.array[9*e+8]=i[2]
                }
                ))
              }
              )),a.needsUpdate=!0
            }
            
          }
          ;
          return n.update=function(n) {
            
            var r=n.hover,a=n.selection;
            e=r,t=a
          }
          ,n
        }
        (),r.state= {
          
          dragging:!1
        }
        ,r
      }
      return Object(c.a)(n,[ {
        
        key:"render",value:function() {
          
          var e=this.props,t=e.plushie,n=e.hover,r=e.selection;
          return this.colors.update( {
            
            hover:t.pattern[n],selection:t.pattern[r]
          }
          ),Object(T.jsxs)("div", {
            
            className:"Pattern Renderer",children:[Object(T.jsxs)(U, {
              
              children:[Object(T.jsx)(L, {
                
                
              }
              ),Object(T.jsx)(D, {
                
                
              }
              ),Object(T.jsx)(F, {
                
                plushie:this.props.plushie,modules:[B( {
                  
                  hover:this.hover,unhover:this.unhover,click:this.click,mouseDown:this.mouseDown,mouseUp:this.mouseUp
                }
                ),this.colors]
              }
              ),Object(T.jsx)(_, {
                
                disabled:this.state.dragging
              }
              )]
            }
            ),this.props.setFurDirection&&Object(T.jsx)("div", {
              
              className:"hint",children:"Click and drag on the selected piece front-to-back to set fur direction."
            }
            )]
          }
          )
        }
        
      }
      ]),n
    }
    (r.Component),nn=function(e) {
      
      Object(l.a)(n,e);
      var t=Object(u.a)(n);
      function n(e) {
        
        var r;
        return Object(o.a)(this,n),(r=t.call(this,e)).setHoverPiece=function(e) {
          
          r.setState( {
            
            hover:e
          }
          )
        }
        ,r.setSelectedPiece=function(e) {
          
          var t=r.props.plushie.pattern;
          e&&"undefined"!==typeof t[e].linkedWith?r.setState( {
            
            selection:t[e].linkedWith,setFurDirection:!1
          }
          ):r.setState( {
            
            selection:e,setFurDirection:!1
          }
          )
        }
        ,r.toggleSetFurDirection=function() {
          
          r.setState((function(e) {
            
            return {
              
              setFurDirection:!e.setFurDirection
            }
            
          }
          ))
        }
        ,r.state= {
          
          hover:void 0,selection:void 0,setFurDirection:!1
        }
        ,r
      }
      return Object(c.a)(n,[ {
        
        key:"render",value:function() {
          
          return Object(T.jsxs)("div", {
            
            className:"plushie-content",children:[Object(T.jsx)(v.a, {
              
              attached:!0,className:"plushie-info",children:Object(T.jsx)(Jt, {
                
                plushie:this.props.plushie,updatePlushie:this.props.updatePlushie,selection:this.state.selection,qualityViewActive:this.state.qualityViewActive,setFurDirection:this.state.setFurDirection,toggleSetFurDirection:this.toggleSetFurDirection
              }
              )
            }
            ),Object(T.jsx)("div", {
              
              className:"plushie-render",children:Object(T.jsx)(tn, {
                
                plushie:this.props.plushie,setHoverPiece:this.setHoverPiece,setSelectedPiece:this.setSelectedPiece,hover:this.state.hover,selection:this.state.selection,setFurDirection:this.state.setFurDirection,toggleSetFurDirection:this.toggleSetFurDirection,updatePlushie:this.props.updatePlushie
              }
              )
            }
            )]
          }
          )
        }
        
      }
      ]),n
    }
    (r.Component),rn=n(243),an=n(117),sn=(n(217),function(e) {
      
      Object(l.a)(n,e);
      var t=Object(u.a)(n);
      function n() {
        
        var e;
        Object(o.a)(this,n);
        for(var r=arguments.length,a=new Array(r),i=0;
        i<r;
        i++) a[i]=arguments[i];
        return(e=t.call.apply(t,[this].concat(a))).removeColor=function(t) {
          
          return function() {
            
            if(1!==e.props.plushie.color.length) {
              
              var n= {
                
                
              }
              ;
              e.props.plushie.pattern.forEach((function(e,r) {
                
                e.color===t?n[r]= {
                  
                  color: {
                    
                    $set:0
                  }
                  
                }
                :e.color>t&&(n[r]= {
                  
                  color: {
                    
                    $set:e.color-1
                  }
                  
                }
                )
              }
              )),e.props.updatePlushie( {
                
                color: {
                  
                  $splice:[[t,1]]
                }
                ,pattern:n
              }
              )
            }
            
          }
          
        }
        ,e.addColor=function() {
          
          e.props.updatePlushie( {
            
            color: {
              
              $push:[ {
                
                color:"#9627ba",name:Object(an.a)(e.props.plushie.color.length)
              }
              ]
            }
            
          }
          )
        }
        ,e.selectColor=function(t) {
          
          return function() {
            
            e.props.setColor(t)
          }
          
        }
        ,e
      }
      return Object(c.a)(n,[ {
        
        key:"componentDidUpdate",value:function(e) {
          
          e.plushie.color.length<this.props.plushie.color.length&&setTimeout((function() {
            
            var e=document.querySelectorAll('input[type="color"]');
            e[e.length-1].click()
          }
          ))
        }
        
      }
      , {
        
        key:"render",value:function() {
          
          var e=this,t=this.props.plushie;
          return Object(T.jsxs)("div", {
            
            className:"Color InfoBox",children:[Object(T.jsx)(w.a, {
              
              as:"h1",children:"Colors"
            }
            ),t.color.map((function(n,r) {
              
              var a=n.color,i=n.name,s=Object(T.jsx)(O.a, {
                
                compact:!0,size:"small",negative:!0,basic:!0,attached:"left",icon:"trash alternate outline",disabled:1===t.color.length,onClick:e.removeColor(r)
              }
              ),o=function(t) {
                
                e.props.updatePlushie( {
                  
                  color:Object(Rt.a)( {
                    
                    
                  }
                  ,r, {
                    
                    color: {
                      
                      $set:t.target.value
                    }
                    
                  }
                  )
                }
                )
              }
              ;
              return Object(T.jsxs)("div", {
                
                className:"color",children:[1===t.color.length?Object(T.jsx)(rn.a, {
                  
                  content:"Last color cannot be removed",trigger:Object(T.jsx)("div", {
                    
                    children:s
                  }
                  )
                }
                ):s,Object(T.jsx)("input", {
                  
                  className:"nameInput",type:"text",value:i,onChange:function(t) {
                    
                    return e.props.updatePlushie( {
                      
                      color:Object(Rt.a)( {
                        
                        
                      }
                      ,r, {
                        
                        name: {
                          
                          $set:t.target.value
                        }
                        
                      }
                      )
                    }
                    )
                  }
                  
                }
                ),Object(T.jsx)("div", {
                  
                  className:"colorInput",style: {
                    
                    backgroundColor:a
                  }
                  ,children:Object(T.jsx)("input", {
                    
                    type:"color",value:a,onInput:o,onChange:o
                  }
                  )
                }
                ),Object(T.jsx)(O.a, {
                  
                  compact:!0,size:"small",basic:e.props.color!==r,attached:"right",color:"violet",icon:"paint brush",onClick:e.selectColor(r)
                }
                )]
              }
              ,r)
            }
            )),Object(T.jsx)(O.a, {
              
              basic:!0,fluid:!0,size:"small",color:"violet",icon:"plus",content:"Add Color",labelPosition:"left",onClick:this.addColor
            }
            )]
          }
          )
        }
        
      }
      ]),n
    }
    (r.Component)),on=(n(218),function(e) {
      
      Object(l.a)(n,e);
      var t=Object(u.a)(n);
      function n() {
        
        var e;
        Object(o.a)(this,n);
        for(var r=arguments.length,a=new Array(r),i=0;
        i<r;
        i++) a[i]=arguments[i];
        return(e=t.call.apply(t,[this].concat(a))).click=function(t,n) {
          
          if("undefined"!==typeof e.props.color) if(t) {
            
            var r=e.props.plushie.pattern.find((function(e) {
              
              return-1!==e.faces.indexOf(t.faceIndex)
            }
            ));
            e.props.updatePlushie( {
              
              pattern:Object(Rt.a)( {
                
                
              }
              ,e.props.plushie.pattern.indexOf(r), {
                
                color: {
                  
                  $set:e.props.color
                }
                
              }
              )
            }
            )
          }
          else e.props.setColor(void 0)
        }
        ,e
      }
      return Object(c.a)(n,[ {
        
        key:"render",value:function() {
          
          return Object(T.jsxs)("div", {
            
            className:"Color Renderer",children:[Object(T.jsxs)(U, {
              
              children:[Object(T.jsx)(L, {
                
                
              }
              ),Object(T.jsx)(D, {
                
                
              }
              ),Object(T.jsx)(F, {
                
                plushie:this.props.plushie,modules:[V,q,B( {
                  
                  click:this.click
                }
                )]
              }
              ),Object(T.jsx)(_, {
                
                
              }
              )]
            }
            ),"undefined"!==typeof this.props.color&&Object(T.jsx)("div", {
              
              className:"hint",children:"Click on the model to apply the selected color."
            }
            )]
          }
          )
        }
        
      }
      ]),n
    }
    (r.Component)),cn=function(e) {
      
      Object(l.a)(n,e);
      var t=Object(u.a)(n);
      function n(e) {
        
        var r;
        return Object(o.a)(this,n),(r=t.call(this,e)).setColor=function(e) {
          
          r.setState( {
            
            color:e
          }
          )
        }
        ,r.createPlushieImage=Se()((function() {
          
          var e=document.createElement("div");
          e.style.width="270px",e.style.height="250px",document.body.appendChild(e),s.a.render(Object(T.jsxs)(U, {
            
            view:"side",children:[Object(T.jsx)(L, {
              
              
            }
            ),Object(T.jsx)(D, {
              
              position:[-1,1,0]
            }
            ),Object(T.jsx)(F, {
              
              plushie:r.props.plushie,modules:[V,q.Immediate,function() {
                
                return function(e,t) {
                  
                  t.rotation.y=-.5
                }
                
              }
              ]
            }
            )]
          }
          ),e,(function() {
            
            r.props.updatePlushie( {
              
              image: {
                
                $set:e.querySelector("canvas").toDataURL("image/png")
              }
              
            }
            ),document.body.removeChild(e),s.a.unmountComponentAtNode(e)
          }
          ))
        }
        ),300),r.state= {
          
          color:void 0
        }
        ,r
      }
      return Object(c.a)(n,[ {
        
        key:"render",value:function() {
          
          var e=this,t=function() {
            
            var t;
            (t=e.props).updatePlushie.apply(t,arguments),e.createPlushieImage()
          }
          ;
          return Object(T.jsxs)("div", {
            
            className:"plushie-content",children:[Object(T.jsx)(v.a, {
              
              attached:!0,className:"plushie-info",children:Object(T.jsx)(sn, {
                
                plushie:this.props.plushie,updatePlushie:t,color:this.state.color,setColor:this.setColor
              }
              )
            }
            ),Object(T.jsx)("div", {
              
              className:"plushie-render",children:Object(T.jsx)(on, {
                
                plushie:this.props.plushie,updatePlushie:t,color:this.state.color,setColor:this.setColor
              }
              )
            }
            )]
          }
          )
        }
        
      }
      ]),n
    }
    (r.Component),ln=function(e) {
      
      Object(l.a)(n,e);
      var t=Object(u.a)(n);
      function n() {
        
        return Object(o.a)(this,n),t.apply(this,arguments)
      }
      return Object(c.a)(n,[ {
        
        key:"render",value:function() {
          
          return Object(T.jsx)("span", {
            
            children:"No Content defined this view"
          }
          )
        }
        
      }
      ]),n
    }
    (r.Component),un=function(e) {
      
      Object(l.a)(n,e);
      var t=Object(u.a)(n);
      function n() {
        
        return Object(o.a)(this,n),t.apply(this,arguments)
      }
      return Object(c.a)(n,[ {
        
        key:"render",value:function() {
          
          var e;
          switch(this.props.view) {
            
            case"overview":e=Ue;
            break;
            case"print":e=Et;
            break;
            case"size":e=st;
            break;
            case"markings":e=Vt;
            break;
            case"pattern":e=nn;
            break;
            case"colors":e=cn;
            break;
            default:e=ln
          }
          return Object(T.jsx)(e, {
            
            plushie:this.props.plushie,updatePlushie:this.props.updatePlushie
          }
          )
        }
        
      }
      ]),n
    }
    (r.Component),hn=(n(219),function(e) {
      
      Object(l.a)(n,e);
      var t=Object(u.a)(n);
      function n(e) {
        
        var r;
        return Object(o.a)(this,n),(r=t.call(this,e)).getFileKey=function() {
          
          var e=r.props.match.params.id;
          return+e.substr(0,e.indexOf("--"))
        }
        ,r.saveToFile=function() {
          
          Pe.a.saveAs(new Blob([JSON.stringify(r.state.data)], {
            
            type:"text/plain;charset=utf-8"
          }
          ),r.state.data.name.replace(/[^a-z0-9]/gi,"_").toLowerCase()+".plush")
        }
        ,r.changeView=function(e) {
          
          r.props.history.replace("/plushie/"+r.props.match.params.id+"/"+e)
        }
        ,r.handlePlushieUpdate=function(e) {
          
          r.setState((function(t) {
            
            return {
              
              data:Q()(t.data,e)
            }
            
          }
          ))
        }
        ,r.savePlushieToLocalStorage=Se()((function() {
          
          var e=Q()(r.state.data, {
            
            marking:function(e) {
              
              return e.map((function(e) {
                
                return Object(z.a)(Object(z.a)( {
                  
                  
                }
                ,e), {
                  
                  
                }
                , {
                  
                  node:null
                }
                )
              }
              ))
            }
            
          }
          );
          Object(k.d)(e,r.getFileKey())
        }
        ),300),r.state= {
          
          isLoading:!0,error:null,waitingForSave:!1
        }
        ,r
      }
      return Object(c.a)(n,[ {
        
        key:"componentDidMount",value:function() {
          
          var e=Object(p.a)(d.a.mark((function e() {
            
            var t;
            return d.a.wrap((function(e) {
              
              for(;
              ;
              ) switch(e.prev=e.next) {
                
                case 0:return e.next=2,Object(k.a)(this.getFileKey());
                case 2:return t=e.sent,e.next=5,pn(t);
                case 5:t=e.sent,this.setState( {
                  
                  data:t,isLoading:!1
                }
                );
                case 7:case"end":return e.stop()
              }
              
            }
            ),e,this)
          }
          )));
          return function() {
            
            return e.apply(this,arguments)
          }
          
        }
        ()
      }
      , {
        
        key:"componentDidUpdate",value:function() {
          
          this.savePlushieToLocalStorage()
        }
        
      }
      , {
        
        key:"render",value:function() {
          
          if(this.state.isLoading) return Object(T.jsx)(m.a, {
            
            active:!0,inverted:!0,children:Object(T.jsx)(b.a, {
              
              inverted:!0,size:"huge",children:"Loading Plushie"
            }
            )
          }
          );
          if(this.state.error) return Object(T.jsx)(m.a, {
            
            active:!0,inverted:!0,children:Object(T.jsxs)(g.a, {
              
              children:[Object(T.jsx)(y.a, {
                
                name:"warning",size:"huge",color:"red"
              }
              ),Object(T.jsxs)(ke.a, {
                
                children:[Object(T.jsx)(ke.a.Header, {
                  
                  children:"Something went wrong :("
                }
                ),Object(T.jsx)("p", {
                  
                  children:this.state.error
                }
                )]
              }
              )]
            }
            )
          }
          );
          if(this.state.data) {
            
            var e=this.props.location.pathname.substr(this.props.location.pathname.lastIndexOf("/")+1);
            return Object(T.jsxs)("div", {
              
              className:"plushie",children:[Object(T.jsx)(Ae, {
                
                name:this.state.data.name,save:this.saveToFile,view:e
              }
              ),Object(T.jsxs)("div", {
                
                className:"plushie-content",children:[Object(T.jsx)(Ee, {
                  
                  view:e,plushie:this.state.data,changeView:this.changeView
                }
                ),Object(T.jsx)(un, {
                  
                  view:e,plushie:this.state.data,updatePlushie:this.handlePlushieUpdate
                }
                )]
              }
              )]
            }
            )
          }
          
        }
        
      }
      ]),n
    }
    (r.Component)),dn=Object(C.f)(hn);
    function pn(e) {
      
      return new Promise((function(t,n) {
        
        var r=e.marking,a=r.length;
        0===a&&t(e);
        var i=function() {
          
          --a<=0&&t(e)
        }
        ;
        r.forEach((function(e) {
          
          var t=new Image;
          e.node=t,t.addEventListener("load",i),t.src=e.img
        }
        ))
      }
      ))
    }
    s.a.render(Object(T.jsxs)(Ce.a, {
      
      children:[Object(T.jsx)(C.b, {
        
        exact:!0,path:"/",component:we
      }
      ),Object(T.jsx)(C.b, {
        
        path:"/plushie/:id/:view?",component:dn
      }
      )]
    }
    ),document.getElementById("root"))
  }
  
}
,[[220,1,2]]]);