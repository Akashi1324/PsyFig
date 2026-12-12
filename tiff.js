(() => {
  "use strict";
  // TIFF LZW codes are emitted most significant bit first. Each strip is independent.
  function compress(rgb){
    const bytes=new Uint8Array(Math.ceil(rgb.length*1.6)+32);
    const dictionary=new Map();
    let offset=0,buffer=0,bits=0,width=9,next=258;
    function write(code){
      buffer=(buffer<<width)|code;
      bits+=width;
      while(bits>=8){
        bits-=8;
        bytes[offset++]=(buffer>>>bits)&255;
      }
    }
    write(256);
    let prefix=rgb[0];
    for(let i=1;i<rgb.length;i++){
      const key=prefix*256+rgb[i];
      const combined=dictionary.get(key);
      if(combined!==undefined){prefix=combined;continue;}
      write(prefix);
      dictionary.set(key,next++);
      if(next===(1<<width))width++;
      if(next===4094){
        write(256);dictionary.clear();width=9;next=258;
      }
      prefix=rgb[i];
    }
    write(prefix);
    if(next===(1<<width)-1)width++;
    write(257);
    if(bits)bytes[offset++]=(buffer<<(8-bits))&255;
    return bytes.slice(0,offset);
  }
  function encode({data,width,height},dpi){
    const rowsPerStrip=Math.min(height,Math.max(1,Math.floor(65536/(3*width))));
    const count=Math.ceil(height/rowsPerStrip);
    const strips=[];
    for(let y=0;y<height;y+=rowsPerStrip){
      const rgb=new Uint8Array(width*3*Math.min(rowsPerStrip,height-y));
      let pos=y*width*4;
      for(let i=0;i<rgb.length;i+=3){
        rgb[i]=data[pos];rgb[i+1]=data[pos+1];rgb[i+2]=data[pos+2];
        pos+=4;
      }
      strips.push(compress(rgb));
    }
    const numTags=13;
    const sizes=8+2+12*numTags+4;
    const resolution=sizes+6;
    const offsets=resolution+8;
    const lengths=offsets+4*count;
    const header=new Uint8Array(lengths+4*count);
    const view=new DataView(header.buffer);
    const short=(at,v)=>view.setUint16(at,v,true);
    const long=(at,v)=>view.setUint32(at,v,true);
    short(0,0x4949);short(2,42);long(4,8);short(8,numTags);
    let at=10;
    function tag(id,type,n,value){
      short(at,id);short(at+2,type);long(at+4,n);long(at+8,value);
      at+=12;
    }
    tag(256,4,1,width);tag(257,4,1,height);
    tag(258,3,3,sizes);tag(259,3,1,5);tag(262,3,1,2);
    tag(273,4,count,count===1?header.length:offsets);
    tag(277,3,1,3);tag(278,4,1,rowsPerStrip);
    tag(279,4,count,count===1?strips[0].length:lengths);
    tag(282,5,1,resolution);tag(283,5,1,resolution);
    tag(284,3,1,1);tag(296,3,1,2);
    for(let i=0;i<3;i++)short(sizes+i*2,8);
    long(resolution,dpi);long(resolution+4,1);
    let position=header.length;
    strips.forEach((strip,i)=>{
      long(offsets+4*i,position);long(lengths+4*i,strip.length);position+=strip.length;
    });
    return new Blob([header,...strips],{type:"image/tiff"});
  }
  globalThis.PsyTiff={encode};
})();
