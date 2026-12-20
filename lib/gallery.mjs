// Each Commons file page documents the work, its source and public-domain status.
const works = [
  ["night","The Starry Night","Vincent van Gogh","1889","e/ea/Van_Gogh_-_Starry_Night_-_Google_Art_Project.jpg",1280,"50% 40%","#2d4865"],
  ["sunrise","Impression, Sunrise","Claude Monet","1872","5/54/Claude_Monet,_Impression,_soleil_levant.jpg",0,"50% 50%","#977963"],
  ["lisa","Mona Lisa","Leonardo da Vinci","Early 1500s","e/ec/Mona_Lisa,_by_Leonardo_da_Vinci,_from_C2RMF_retouched.jpg",960,"50% 24%","#544c34"],
  ["wave","The Great Wave off Kanagawa","Katsushika Hokusai","c. 1831","0/0d/Great_Wave_off_Kanagawa2.jpg",1280,"50% 45%","#385771"],
  ["pearl","Girl with a Pearl Earring","Johannes Vermeer","c. 1665","c/ce/Girl_with_a_Pearl_Earring.jpg",960,"50% 40%","#45392c"],
  ["fog","Wanderer above the Sea of Fog","Caspar David Friedrich","c. 1818","b/b9/Caspar_David_Friedrich_-_Wanderer_above_the_sea_of_fog.jpg",960,"50% 42%","#697874"]
];
export const artworks=works.map(([id,title,artist,year,path,width,position,color])=>{
  const name=path.split("/").pop();
  const sized=(size,host)=>"https://"+host+".wikimedia.org/wikipedia/commons/thumb/"+path+"/"+size+"px-"+name;
  const original="https://upload.wikimedia.org/wikipedia/commons/"+path;
  const hosts=id==="lisa"?["thumb","upload"]:["upload","thumb"];
  const urls=width?hosts.map(host=>sized(width,host)):[original,sized(960,"thumb")];
  return {id,title,artist,year,position,color,source:"https://commons.wikimedia.org/wiki/File:"+name,urls};
});
